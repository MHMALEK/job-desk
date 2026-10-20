import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createApplication } from "@/server/applications";

type Db = SupabaseClient;

export type PostingRow = {
  id: string;
  portal: string;
  company: string;
  role: string;
  location: string;
  job_url: string;
  posted_on: string;
  body: string;
  status: string;
  created_at: string;
};

type Hit = {
  portal: string;
  externalId: string;
  company: string;
  role: string;
  location: string;
  url: string;
  postedOn: string;
  body: string;
};

const COUNTRIES: [RegExp, string][] = [
  [/\b(netherlands|nederland|amsterdam|rotterdam|utrecht|eindhoven|the hague)\b/i, "NL"],
  [/\b(germany|deutschland|berlin|munich|hamburg)\b/i, "DE"],
  [/\b(denmark|danmark|copenhagen|københavn|aarhus)\b/i, "DK"],
  [/\b(france|paris)\b/i, "FR"],
  [/\b(belgium|brussels|brussel)\b/i, "BE"],
  [/\b(sweden|stockholm)\b/i, "SE"],
  [/\b(united kingdom|london|manchester)\b/i, "GB"],
];

function vendorRoot() {
  return join(process.cwd(), "vendor/ai-job-search");
}

function hostname(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Unknown company";
  }
}

function countryCode(location: string) {
  const match = COUNTRIES.find(([pattern]) => pattern.test(location));
  return match?.[1] ?? "";
}

export function listPortals() {
  const root = join(vendorRoot(), ".agents/skills");
  return readdirSync(root).flatMap((name) => {
    const skillPath = join(root, name, "SKILL.md");
    const cli = join(root, name, "cli/cli.mjs");
    if (!existsSync(skillPath)) return [];
    const frontmatter = readFileSync(skillPath, "utf8").split("---")[1] ?? "";
    const enabled = !/^enabled:\s*false\b/m.test(frontmatter);
    return [{ name, enabled, cli }];
  });
}

function portalArgs(name: string, input: { query: string; location: string }) {
  if (name === "linkedin-search") {
    return ["search", "--location", input.location || "Remote", "--query", input.query, "--jobage", "14", "--limit", "10", "--format", "json"];
  }
  if (name === "freehire-search") {
    const place = input.location && input.location.toLowerCase() !== "remote" ? input.location : "";
    const query = place && !input.query.toLowerCase().includes(place.toLowerCase()) ? `${input.query} ${place}` : input.query;
    const args = ["search", "--query", query, "--jobage", "14", "--limit", "10", "--no-description", "--format", "json"];
    const country = countryCode(input.location);
    if (country) args.push("--country", country);
    return args;
  }
  return null;
}

function run(file: string, args: string[]) {
  return new Promise<{ code: number; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, [file, ...args], { cwd: process.cwd() });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("The portal search timed out."));
    }, 45_000);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

function jobKey(company: string, title: string, url: string) {
  const result = spawnSync(
    "python3",
    [join(vendorRoot(), "tools/job_key.py"), "--company", company, "--title", title, "--url", url],
    { encoding: "utf8" },
  );
  const key = result.stdout.trim();
  if (result.status !== 0 || !key) throw new Error("Could not build a job key.");
  return key;
}

function parsePortalJson(stdout: string) {
  const start = stdout.indexOf("{");
  const end = stdout.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The portal did not return JSON.");
  return JSON.parse(stdout.slice(start, end + 1)) as { results?: Record<string, unknown>[] } | Record<string, unknown>;
}

function hitsFrom(portal: string, stdout: string): Hit[] {
  const parsed = parsePortalJson(stdout);
  const rows = "results" in parsed && Array.isArray(parsed.results) ? parsed.results : [parsed];
  return rows.flatMap((row) => {
    const role = String(row.title ?? "").trim();
    const url = String(row.url ?? "").trim();
    if (!role || !url.startsWith("http")) return [];
    return [
      {
        portal,
        externalId: String(row.id ?? ""),
        company: String(row.company ?? "").trim(),
        role,
        location: String(row.location ?? "").trim(),
        url: url.split("#")[0],
        postedOn: String(row.date ?? "").trim(),
        body: String(row.description ?? "").trim().slice(0, 20_000),
      },
    ];
  });
}

async function searchPortal(name: string, cli: string, input: { query: string; location: string }) {
  const args = portalArgs(name, input);
  if (!args) return { name, added: [] as Hit[], error: "This portal is installed, and the worker does not know its flags yet." };
  if (!existsSync(cli)) return { name, added: [] as Hit[], error: "Run npm run build:portals before searching." };
  try {
    const result = await run(cli, args);
    if (result.code !== 0) {
      const message = result.stderr.trim() || `The ${name} search failed.`;
      return { name, added: [] as Hit[], error: message.slice(0, 300) };
    }
    return { name, added: hitsFrom(name, result.stdout), error: "" };
  } catch (error) {
    return { name, added: [] as Hit[], error: error instanceof Error ? error.message : "The portal search failed." };
  }
}

export async function listPostings(db: Db, userId: string) {
  const { data, error } = await db
    .from("postings")
    .select("id, portal, company, role, location, job_url, posted_on, body, status, created_at")
    .eq("user_id", userId)
    .eq("status", "new")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as PostingRow[];
}

export async function scrapePostings(db: Db, userId: string, input: { query: string; location: string }) {
  const query = input.query.trim();
  const location = input.location.trim();
  if (!query) throw new Error("Add a role or keyword to search for.");

  const portals = listPortals();
  const enabled = portals.filter((portal) => portal.enabled);
  const skipped = portals.filter((portal) => !portal.enabled).map((portal) => portal.name);
  const runs = await Promise.all(enabled.map((portal) => searchPortal(portal.name, portal.cli, { query, location })));

  const { data: existingPostings } = await db.from("postings").select("job_key, job_url").eq("user_id", userId);
  const { data: existingApplications } = await db.from("applications").select("company, role, job_url").eq("user_id", userId);
  const keys = new Set((existingPostings ?? []).map((row) => row.job_key as string));
  const urls = new Set((existingPostings ?? []).map((row) => row.job_url as string));
  for (const row of existingApplications ?? []) {
    if (row.job_url) urls.add(row.job_url as string);
  }
  const tracked = new Set(
    (existingApplications ?? []).map((row) => `${String(row.company).toLowerCase()}|${String(row.role).toLowerCase()}`),
  );

  let added = 0;
  for (const runResult of runs) {
    if (runResult.error) continue;
    for (const hit of runResult.added) {
      const company = hit.company || hostname(hit.url);
      const pair = `${company.toLowerCase()}|${hit.role.toLowerCase()}`;
      if (urls.has(hit.url) || tracked.has(pair)) continue;
      let key = "";
      try {
        key = jobKey(company, hit.role, hit.url);
      } catch {
        continue;
      }
      if (keys.has(key)) continue;
      keys.add(key);
      urls.add(hit.url);
      const { error } = await db.from("postings").insert({
        user_id: userId,
        portal: hit.portal,
        external_id: hit.externalId,
        company,
        role: hit.role,
        location: hit.location,
        job_url: hit.url,
        posted_on: hit.postedOn,
        body: hit.body,
        job_key: key,
        status: "new",
      });
      if (!error) added += 1;
    }
  }

  return {
    added,
    skipped,
    portals: runs.map((runResult) => ({ name: runResult.name, count: runResult.added.length, error: runResult.error })),
  };
}

export async function savePosting(db: Db, userId: string, id: string) {
  const { data, error } = await db.from("postings").select("*").eq("user_id", userId).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("That posting does not exist.");
  let body = String(data.body ?? "");
  if (body.trim().length < 40 && data.external_id) {
    const cli = join(vendorRoot(), ".agents/skills", String(data.portal), "cli/cli.mjs");
    const args = ["detail", String(data.external_id), "--format", "json"];
    if (data.portal === "freehire-search") args.push("--description-format", "text");
    const detail = await run(cli, args);
    if (detail.code === 0) {
      const job = JSON.parse(detail.stdout) as { description?: string; isActive?: boolean };
      if (job.isActive === false) {
        await db.from("postings").update({ status: "skipped" }).eq("user_id", userId).eq("id", id);
        throw new Error("That posting is no longer accepting applications.");
      }
      body = String(job.description ?? body);
      await db.from("postings").update({ body }).eq("user_id", userId).eq("id", id);
    }
  }
  const adText = body.trim().length >= 40 ? body : `${data.role} at ${data.company}.\n\n${data.job_url}`;
  const created = await createApplication(db, userId, {
    company: String(data.company),
    role: String(data.role),
    jobUrl: String(data.job_url),
    adText,
    source: "discovery",
    draft: false,
  });
  await db.from("postings").update({ status: "saved" }).eq("user_id", userId).eq("id", id);
  return created;
}
