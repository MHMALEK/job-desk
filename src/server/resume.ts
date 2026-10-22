import type { SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "materials";

function resumePath(userId: string) {
  return `${userId}/profile/resume`;
}

function metaPath(userId: string) {
  return `${userId}/profile/resume.json`;
}

export type ResumeFile = {
  fileName: string;
  mimeType: string;
  base64: string;
  size: number;
};

export async function saveResume(
  db: SupabaseClient,
  userId: string,
  input: { fileName: string; mimeType: string; bytes: Buffer },
) {
  const path = resumePath(userId);
  const { error } = await db.storage.from(BUCKET).upload(path, input.bytes, {
    upsert: true,
    contentType: input.mimeType || "application/octet-stream",
    cacheControl: "3600",
  });
  if (error) throw new Error(error.message);

  const meta = {
    fileName: input.fileName.slice(0, 180),
    mimeType: input.mimeType || "application/octet-stream",
    size: input.bytes.length,
    updatedAt: new Date().toISOString(),
  };
  const { error: metaError } = await db.storage.from(BUCKET).upload(metaPath(userId), Buffer.from(JSON.stringify(meta)), {
    upsert: true,
    contentType: "application/json",
    cacheControl: "3600",
  });
  if (metaError) throw new Error(metaError.message);
  return meta;
}

export async function loadResumeMeta(db: SupabaseClient, userId: string) {
  const { data, error } = await db.storage.from(BUCKET).download(metaPath(userId));
  if (error || !data) return null;
  try {
    const text = await data.text();
    const parsed = JSON.parse(text) as { fileName?: string; mimeType?: string; size?: number };
    if (!parsed.fileName) return null;
    return {
      fileName: parsed.fileName,
      mimeType: parsed.mimeType || "application/octet-stream",
      size: parsed.size ?? 0,
    };
  } catch {
    return null;
  }
}

export async function loadResume(db: SupabaseClient, userId: string): Promise<ResumeFile | null> {
  const meta = await loadResumeMeta(db, userId);
  const { data, error } = await db.storage.from(BUCKET).download(resumePath(userId));
  if (error || !data) return null;
  const buffer = Buffer.from(await data.arrayBuffer());
  if (!buffer.length) return null;
  return {
    fileName: meta?.fileName || "resume.pdf",
    mimeType: meta?.mimeType || "application/pdf",
    base64: buffer.toString("base64"),
    size: buffer.length,
  };
}

export async function deleteResume(db: SupabaseClient, userId: string) {
  await db.storage.from(BUCKET).remove([resumePath(userId), metaPath(userId)]);
}

export function isResumeField(field: { fieldName?: string; fieldType?: string; label?: string }) {
  const key = `${field.fieldName ?? ""} ${field.label ?? ""}`.toLowerCase();
  if (field.fieldType === "file") {
    return /resume|cv|curriculum|vitae|attach|upload|document/.test(key) || !/cover|photo|headshot|image/.test(key);
  }
  return /resume|cv\b|curriculum.?vitae/.test(key);
}
