const PRIVATE_HOST =
  /^(localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?$)/i;

export type AdText = {
  text: string;
  title: string;
  company: string;
  ats: string | null;
};

export function htmlToText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h1|h2|h3|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function parsePublicUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("That is not a valid URL.");
  }
  if (!/^https?:$/.test(url.protocol) || PRIVATE_HOST.test(url.hostname)) {
    throw new Error("Only public http(s) URLs can be fetched.");
  }
  return url;
}

const titleCase = (slug: string) => slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

async function getJson(url: string) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) return null;
  return (await response.json()) as Record<string, unknown>;
}

async function greenhouse(url: URL): Promise<AdText | null> {
  const match = url.pathname.match(/^\/([^/]+)\/jobs\/(\d+)/);
  if (!match) return null;
  const job = await getJson(`https://boards-api.greenhouse.io/v1/boards/${match[1]}/jobs/${match[2]}`);
  if (!job) return null;
  const location = (job.location as { name?: string } | undefined)?.name;
  return {
    ats: "greenhouse",
    title: String(job.title ?? ""),
    company: String(job.company_name ?? titleCase(match[1])),
    text: [job.title, location, htmlToText(String(job.content ?? ""))].filter(Boolean).join("\n\n"),
  };
}

async function lever(url: URL): Promise<AdText | null> {
  const match = url.pathname.match(/^\/([^/]+)\/([0-9a-f-]{36})/i);
  if (!match) return null;
  const job = await getJson(`https://api.lever.co/v0/postings/${match[1]}/${match[2]}`);
  if (!job) return null;
  const lists = ((job.lists as { text?: string; content?: string }[] | undefined) ?? []).map(
    (list) => `${list.text ?? ""}\n${htmlToText(String(list.content ?? ""))}`,
  );
  return {
    ats: "lever",
    title: String(job.text ?? ""),
    company: titleCase(match[1]),
    text: [job.text, job.descriptionPlain, ...lists, job.additionalPlain].filter(Boolean).join("\n\n"),
  };
}

async function ashby(url: URL): Promise<AdText | null> {
  const match = url.pathname.match(/^\/([^/]+)\/([0-9a-f-]{36})/i);
  if (!match) return null;
  const board = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${match[1]}`);
  const jobs =
    (board?.jobs as { id: string; title?: string; location?: string; descriptionPlain?: string }[] | undefined) ?? [];
  const job = jobs.find((candidate) => candidate.id === match[2]);
  if (!job) return null;
  return {
    ats: "ashby",
    title: job.title ?? "",
    company: titleCase(match[1]),
    text: [job.title, job.location, job.descriptionPlain].filter(Boolean).join("\n\n"),
  };
}

const READERS: { host: RegExp; read: (url: URL) => Promise<AdText | null> }[] = [
  { host: /(^|\.)greenhouse\.io$/, read: greenhouse },
  { host: /(^|\.)lever\.co$/, read: lever },
  { host: /(^|\.)ashbyhq\.com$/, read: ashby },
];

export async function readAd(rawUrl: string): Promise<AdText> {
  const url = parsePublicUrl(rawUrl);
  const reader = READERS.find((entry) => entry.host.test(url.hostname));
  const fromApi = reader ? await reader.read(url).catch(() => null) : null;
  if (fromApi && fromApi.text.length > 200) {
    return { ...fromApi, text: fromApi.text.slice(0, 15_000) };
  }

  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; JobDesk)" },
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`The page answered ${response.status}. Paste the posting text instead.`);
  const text = htmlToText(await response.text());
  if (text.length < 200) {
    throw new Error("The page has no readable text. Paste the posting instead.");
  }
  return { ats: null, title: "", company: "", text: text.slice(0, 15_000) };
}
