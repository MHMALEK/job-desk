import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { Profile } from "@/lib/schema";
import { complete } from "@/server/letters";

const cache = new Map<string, string>();

function procedure(path: string) {
  const hit = cache.get(path);
  if (hit) return hit;
  const text = readFileSync(join(process.cwd(), "vendor/ai-job-search", path), "utf8");
  cache.set(path, text);
  return text;
}

const SYSTEM = `You run Job desk API routes converted from the ai-job-search commands.
The procedure documents in the user message are the source of truth.
The candidate JSON replaces the local profile files. Use only facts stated there or in the posting.
Do not invent employers, titles, dates, tools, results, languages, or work rights.
When a procedure says to read a local file, use the candidate and posting in this message.
When a procedure says to compile LaTeX or write a .tex file, write plain text. This app prints in the browser.
Salary lookup and company-research scripts are not available. Say that a figure is unknown instead of inventing one.
Return only the JSON object requested, with no markdown fence.`;

function profileText(profile: Profile) {
  const experience = profile.experience
    .map((item) => {
      const dates = [item.start, item.end].filter(Boolean).join(" – ");
      const bullets = item.bullets.map((bullet) => `- ${bullet}`).join("\n");
      return [item.role, item.company, dates].filter(Boolean).join(", ") + (bullets ? `\n${bullets}` : "");
    })
    .filter(Boolean)
    .join("\n\n");
  return [
    profile.name && `Name: ${profile.name}`,
    profile.email && `Email: ${profile.email}`,
    profile.phone && `Phone: ${profile.phone}`,
    profile.linkedin && `LinkedIn: ${profile.linkedin}`,
    profile.github && `GitHub: ${profile.github}`,
    profile.website && `Website: ${profile.website}`,
    profile.location && `Location: ${profile.location}`,
    profile.headline && `Headline: ${profile.headline}`,
    profile.summary && `Summary: ${profile.summary}`,
    experience && `Experience:\n${experience}`,
    profile.skills.length && `Skills: ${profile.skills.join(", ")}`,
    profile.education.length && `Education: ${profile.education.join("; ")}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export type JobPosting = { company: string; role: string; adText: string };

function jobText(job: JobPosting) {
  return `Company: ${job.company}\nRole: ${job.role || "the open role"}\n\nPosting:\n${job.adText.slice(0, 12_000)}`;
}

export function parseModelJson(text: string) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The model did not return JSON.");
  try {
    return JSON.parse(text.slice(start, end + 1)) as unknown;
  } catch {
    throw new Error("The model did not return JSON.");
  }
}

const Score = z.number().min(0).max(100);
export const EvaluationSchema = z.object({
  eligibility: z.enum(["PASS", "FAIL", "UNVERIFIED"]),
  eligibility_note: z.string().default(""),
  language_gate: z.enum(["PASS", "FAIL", "FLAG"]),
  language_note: z.string().default(""),
  location_verdict: z.enum(["PASS", "FAIL", "FLAG"]),
  scores: z
    .object({
      technical: Score,
      experience: Score,
      behavioral: Score,
      career: Score,
    })
    .nullable()
    .default(null),
  strengths: z.array(z.string()).default([]),
  gaps: z.array(z.string()).default([]),
  summary: z.string().default(""),
});

export type Evaluation = z.infer<typeof EvaluationSchema>;

const EVALUATION_SHAPE = `Return this JSON shape:
{
  "eligibility": "PASS" | "FAIL" | "UNVERIFIED",
  "eligibility_note": "quote the posting when this is FAIL or UNVERIFIED, otherwise an empty string",
  "language_gate": "PASS" | "FAIL" | "FLAG",
  "language_note": "quote the requirement and the declared level when FLAG or FAIL, otherwise an empty string",
  "location_verdict": "PASS" | "FAIL" | "FLAG",
  "scores": { "technical": 0, "experience": 0, "behavioral": 0, "career": 0 } or null when a hard gate fails,
  "strengths": ["1 to 3 bullets grounded in the posting and the profile"],
  "gaps": ["1 to 3 honest gaps"],
  "summary": "a short paragraph"
}
A hard gate failure (eligibility FAIL, language FAIL, or location FAIL) sets scores to null and does not invent a fit.`;

export function readEvaluation(body: string): Evaluation | null {
  try {
    const parsed = EvaluationSchema.safeParse(JSON.parse(body));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function blockedReason(evaluation: Evaluation) {
  if (evaluation.eligibility === "FAIL") return evaluation.eligibility_note || "This posting fails the eligibility gate.";
  if (evaluation.language_gate === "FAIL") return evaluation.language_note || "This posting fails the language gate.";
  if (evaluation.location_verdict === "FAIL") return "This posting fails the location gate in the evaluation procedure.";
  return null;
}

async function ask(user: string, options?: { timeoutMs?: number; model?: string }) {
  const { text, model } = await complete(
    [
      { role: "system", content: SYSTEM },
      { role: "user", content: user },
    ],
    { timeoutMs: options?.timeoutMs ?? 90_000, model: options?.model },
  );
  return { text, model };
}

/** Cheap/fast model for extension form fill (override with OPENROUTER_MODEL_FILL). */
function fillModel() {
  return process.env.OPENROUTER_MODEL_FILL || "openai/gpt-4o-mini";
}

export async function rankPosting(profile: Profile, job: JobPosting) {
  const { text, model } = await ask(`Command: /rank. Score this one posting. No company research.
${EVALUATION_SHAPE}

Procedure:
${procedure("skills/04-job-evaluation.md")}

Candidate:
${profileText(profile) || "(The profile is almost empty.)"}

${jobText(job)}`);
  const parsed = EvaluationSchema.safeParse(parseModelJson(text));
  if (!parsed.success) throw new Error("The model returned a score the app could not read.");
  return { evaluation: parsed.data, model };
}

export async function writeLetter(profile: Profile, job: JobPosting) {
  const { text, model } = await ask(`Command: cover letter from /apply.
Follow the tailoring checklist. Write 250 to 300 words of plain paragraphs. No LaTeX, no subject line, no markdown.
Use the posting's language.

Writing style:
${procedure("skills/03-writing-style.md")}

Cover letter procedure:
${procedure("skills/06-cover-letter-templates.md")}

Candidate:
${profileText(profile) || "(The profile is almost empty. Write a short letter that does not invent a career.)"}

${jobText(job)}

Return JSON: { "letter": "the letter" }`);
  const parsed = z.object({ letter: z.string().min(40) }).safeParse(parseModelJson(text));
  if (!parsed.success) throw new Error("The model returned an empty letter.");
  return { letter: parsed.data.letter.trim(), model };
}

export async function prepareMaterials(profile: Profile, job: JobPosting) {
  const { text, model } = await ask(
    `Command: /apply for this one posting.
Run the evaluation first. If eligibility, language, or location is FAIL, set cv and letter to empty strings and do not draft them.
Otherwise write a tailored CV as plain text sections, and a cover letter of 250 to 300 words in plain paragraphs. No LaTeX, no markdown.

${EVALUATION_SHAPE}
Also include "cv" and "letter" strings.

Evaluation procedure:
${procedure("skills/04-job-evaluation.md")}

CV procedure:
${procedure("skills/05-cv-templates.md")}

Writing style:
${procedure("skills/03-writing-style.md")}

Cover letter procedure:
${procedure("skills/06-cover-letter-templates.md")}

Candidate:
${profileText(profile) || "(The profile is almost empty. Do not invent a career.)"}

${jobText(job)}`,
    { timeoutMs: 120_000 },
  );
  const parsed = z
    .object({
      cv: z.string().default(""),
      letter: z.string().default(""),
    })
    .and(EvaluationSchema)
    .safeParse(parseModelJson(text));
  if (!parsed.success) throw new Error("The model returned an application the app could not read.");
  const { cv, letter, ...evaluation } = parsed.data;
  return { evaluation, cv: cv.trim(), letter: letter.trim(), model };
}

export async function interviewPack(profile: Profile, job: JobPosting, submitted: { cv: string; letter: string }) {
  const { text, model } = await ask(
    `Command: /interview for this tracked application.
Write a prep pack in plain text: likely questions, STAR stories that match the submitted CV and letter, and questions for the interviewer.
Do not claim anything the submitted documents do not claim. Say which context is missing.

Interview procedure:
${procedure("skills/07-interview-prep.md")}

Candidate:
${profileText(profile) || "(The profile is almost empty.)"}

${jobText(job)}

Submitted CV:
${submitted.cv || "(No CV has been prepared.)"}

Submitted letter:
${submitted.letter || "(No letter has been prepared.)"}

Return JSON: { "prep": "the prep pack" }`,
    { timeoutMs: 120_000 },
  );
  const parsed = z.object({ prep: z.string().min(40) }).safeParse(parseModelJson(text));
  if (!parsed.success) throw new Error("The model returned an empty interview pack.");
  return { prep: parsed.data.prep.trim(), model };
}

export type FillField = {
  fieldName: string;
  fieldType?: string;
  label?: string;
  options?: string[];
};

function yearsOfExperience(profile: Profile) {
  const years = profile.experience
    .map((job) => parseInt(String(job.start).match(/(19|20)\d{2}/)?.[0] ?? "", 10))
    .filter((year) => Number.isFinite(year) && year > 1970);
  if (!years.length) return null;
  const earliest = Math.min(...years);
  const span = Math.max(0, new Date().getFullYear() - earliest);
  return span > 0 ? String(span) : null;
}

function contactValue(fieldName: string, profile: Profile, label = "") {
  const baseName = fieldName.replace(/__\d+$/, "").toLowerCase();
  const key = `${baseName} ${label}`.toLowerCase().trim();
  const parts = profile.name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? "";
  const last = parts.length > 1 ? parts.slice(1).join(" ") : "";
  const latest = profile.experience[0];
  if (/\buser\s*name\b|username|login/.test(key)) return null;
  if (/resume|curriculum|vitae|\bcv\b|attach.*(file|document)|upload.*(file|document)/.test(key)) return null;
  if (/\bfirst\b|\bgiven\b/.test(key) && /\bname\b/.test(key)) return first || null;
  if (/\b(last|family|surname)\b/.test(key) && /\bname\b/.test(key)) return last || null;
  if (
    /^(name|full_?name)$/.test(baseName) ||
    /\bfull\s*name\b|\byour\s*name\b|\bcandidate\s*name\b/.test(key) ||
    (/\bname\b/.test(key) && !/\b(first|last|family|surname|company|file|user|school|university)\b/.test(key))
  ) {
    return profile.name.trim() || null;
  }
  if (/\be-?mail\b/.test(key)) return profile.email || null;
  if (/\bphone\b|\bmobile\b|\btel\b/.test(key)) return profile.phone || null;
  if (/\blinkedin\b/.test(key)) return profile.linkedin || null;
  if (/\bgithub\b/.test(key)) return profile.github || null;
  if (/\bwebsite\b|\bportfolio\b/.test(key)) return profile.website || null;
  if (/\blocation\b|\bcity\b|\bwhere.*(live|based)\b/.test(key)) return profile.location || null;
  if (/\b(current|present|latest).*(title|role|position)\b|\bjob\s*title\b|\bheadline\b/.test(key)) {
    return latest?.role || profile.headline || null;
  }
  if (/\b(current|present|latest).*(company|employer)\b|\bemployer\b/.test(key)) {
    return latest?.company || null;
  }
  if (/\byears?\s*(of\s*)?experience\b|\bexperience\s*(in\s*)?years\b/.test(key)) {
    return yearsOfExperience(profile);
  }
  if (/\bskills?\b|\btechnologies\b|\btech\s*stack\b/.test(key) && profile.skills.length) {
    return profile.skills.join(", ");
  }
  if (/\beducation\b|\bdegree\b|\buniversity\b|\bschool\b/.test(key) && profile.education.length) {
    return profile.education.join("; ");
  }
  if (/\bsummary\b|\babout\s*(me|you)\b|\bbio\b|\bprofile\b/.test(key) && profile.summary) {
    return profile.summary;
  }
  return null;
}

export async function answerFields(profile: Profile, job: JobPosting, fields: FillField[]) {
  const content: Record<string, string | null> = {};
  // Skip file inputs here — resume bytes are attached separately.
  const textFields = fields.filter((field) => (field.fieldType ?? "text") !== "file");
  for (const field of textFields) {
    const direct = contactValue(field.fieldName, profile, field.label ?? "");
    if (direct) content[field.fieldName] = direct;
  }
  const open = textFields.filter((field) => content[field.fieldName] == null);
  let warning: string | null = null;

  // Always ask the cheap model to map every field from the full profile.
  if (textFields.length > 0) {
    try {
      const { text } = await ask(
        `Command: map EVERY application form field to the candidate profile (cheap fill model).
Match by the human-readable label (fieldName may be a UUID or field_0).
Rules:
- Name / full name → candidate name; first/last name → split name
- Email, phone, location/city, LinkedIn, GitHub, website → matching profile fields
- Current title/role/company → latest experience entry
- Years of experience → compute from experience start years when possible
- Skills / education / summary / about → use those profile sections
- Cover letter / motivation / "why us" / "tell us about yourself" → 180–250 words, plain paragraphs, posting language, grounded only in the profile
- For select fields, pick ONE value that exactly matches an option when options are provided
- If the profile cannot support an answer (visa, salary, illegal questions, unknown), return null — never invent employers, dates, or credentials
- Return a value for each fieldName key exactly as given
- Ignore file/resume upload fields (handled separately)

Candidate:
${profileText(profile) || "(The profile is almost empty.)"}

${jobText(job)}

Fields:
${JSON.stringify(
          textFields.map((field) => ({
            fieldName: field.fieldName,
            fieldType: field.fieldType ?? "text",
            label: field.label ?? field.fieldName,
            options: field.options?.slice(0, 40) ?? undefined,
          })),
        )}

Return JSON only: { "answers": { "<fieldName>": "text or null" } }`,
        { timeoutMs: 90_000, model: fillModel() },
      );
      const parsed = z.object({ answers: z.record(z.string(), z.string().nullable()) }).safeParse(parseModelJson(text));
      if (!parsed.success) throw new Error("The model returned answers the app could not read.");
      for (const field of textFields) {
        const fromModel = parsed.data.answers[field.fieldName];
        if (content[field.fieldName]) continue; // keep high-confidence contact matches
        const value = fromModel ?? null;
        if (field.options?.length && value) {
          const hit = field.options.find((option) => option.toLowerCase() === value.toLowerCase())
            ?? field.options.find((option) => option.toLowerCase().includes(value.toLowerCase()) || value.toLowerCase().includes(option.toLowerCase()));
          content[field.fieldName] = hit ?? null;
        } else {
          content[field.fieldName] = value;
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "The open questions were not answered.";
      const hasContact = Object.values(content).some(Boolean);
      if (!hasContact) throw error;
      warning =
        message.includes("OPENROUTER_API_KEY")
          ? "Contact fields came from your profile. Add OPENROUTER_API_KEY on the server to draft cover-letter and open questions."
          : message;
      for (const field of open) {
        if (content[field.fieldName] == null) content[field.fieldName] = null;
      }
    }
  }
  return { content, warning };
}
