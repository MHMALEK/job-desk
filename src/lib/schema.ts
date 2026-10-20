import { z } from "zod";

export const STATUSES = ["saved", "drafted", "applied", "interview", "offer", "rejected", "no answer"] as const;
export const SOURCES = ["manual", "extension", "discovery"] as const;

export type Status = (typeof STATUSES)[number];
export type Source = (typeof SOURCES)[number];

export const ExperienceSchema = z.object({
  role: z.string().default(""),
  company: z.string().default(""),
  start: z.string().default(""),
  end: z.string().default(""),
  bullets: z.array(z.string()).default([]),
});

export const ProfileSchema = z.object({
  user_id: z.string().default(""),
  name: z.string().default(""),
  email: z.string().default(""),
  phone: z.string().default(""),
  linkedin: z.string().default(""),
  github: z.string().default(""),
  website: z.string().default(""),
  location: z.string().default(""),
  headline: z.string().default(""),
  summary: z.string().default(""),
  experience: z.array(ExperienceSchema).default([]),
  education: z.array(z.string()).default([]),
  skills: z.array(z.string()).default([]),
  updated_at: z.string().optional(),
});

export type Profile = z.infer<typeof ProfileSchema>;
export type Experience = z.infer<typeof ExperienceSchema>;

export function parseProfile(data: unknown): Profile {
  const result = ProfileSchema.safeParse(data ?? {});
  return result.success ? result.data : ProfileSchema.parse({});
}

const lines = (value: string) =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

export function profileFromForm(formData: FormData, userId: string): Profile {
  const experienceRaw = String(formData.get("experience") ?? "[]");
  let experience: Experience[] = [];
  try {
    const parsed = z.array(ExperienceSchema).safeParse(JSON.parse(experienceRaw));
    if (parsed.success) {
      experience = parsed.data
        .map((job) => ({ ...job, bullets: job.bullets.map((bullet) => bullet.trim()).filter(Boolean) }))
        .filter((job) => job.role.trim() || job.company.trim() || job.bullets.length);
    }
  } catch {
    experience = [];
  }

  return parseProfile({
    user_id: userId,
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    linkedin: String(formData.get("linkedin") ?? ""),
    github: String(formData.get("github") ?? ""),
    website: String(formData.get("website") ?? ""),
    location: String(formData.get("location") ?? ""),
    headline: String(formData.get("headline") ?? ""),
    summary: String(formData.get("summary") ?? ""),
    experience,
    education: lines(String(formData.get("education") ?? "")),
    skills: lines(String(formData.get("skills") ?? "")),
  });
}

export const ApplicationInputSchema = z.object({
  company: z.string().trim().default(""),
  role: z.string().trim().default(""),
  jobUrl: z.string().trim().default(""),
  adText: z.string().trim().default(""),
  source: z.enum(SOURCES).default("manual"),
  draft: z.boolean().default(true),
});

export type ApplicationInput = z.infer<typeof ApplicationInputSchema>;

export function statusLabel(status: string) {
  if (status === "no answer") return "No answer";
  return status.slice(0, 1).toUpperCase() + status.slice(1);
}
