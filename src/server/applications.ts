import type { SupabaseClient } from "@supabase/supabase-js";
import { readAd } from "@/server/ads";
import { parseProfile, type ApplicationInput, type Profile, type Status } from "@/lib/schema";
import { answerFields, blockedReason, interviewPack, prepareMaterials, rankPosting, writeLetter, type FillField } from "@/server/workflows";

type Db = SupabaseClient;

export type ApplicationRow = {
  id: string;
  user_id: string;
  company: string;
  role: string;
  job_url: string | null;
  ad_text: string;
  ats: string | null;
  status: Status;
  source: string;
  notes: string;
  applied_at: string | null;
  created_at: string;
  updated_at: string;
};

export type MaterialRow = {
  id: string;
  kind: string;
  body: string;
  model: string | null;
  created_at: string;
};

export type EventRow = {
  id: string;
  kind: string;
  from_status: string | null;
  to_status: string | null;
  note: string;
  created_at: string;
};

async function recordEvent(
  db: Db,
  input: { userId: string; applicationId: string; kind: string; from?: string | null; to?: string | null; note?: string },
) {
  await db.from("events").insert({
    user_id: input.userId,
    application_id: input.applicationId,
    kind: input.kind,
    from_status: input.from ?? null,
    to_status: input.to ?? null,
    note: input.note ?? "",
  });
}

export async function listApplications(db: Db, userId: string) {
  const { data, error } = await db
    .from("applications")
    .select("id, user_id, company, role, job_url, ats, status, source, notes, applied_at, created_at, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as ApplicationRow[];
}

export async function getApplication(db: Db, userId: string, id: string) {
  const { data, error } = await db.from("applications").select("*").eq("user_id", userId).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as ApplicationRow | null) ?? null;
}

export async function latestLetter(db: Db, userId: string, applicationId: string) {
  const materials = await latestMaterials(db, userId, applicationId);
  return materials.letter ?? null;
}

export async function latestMaterials(db: Db, userId: string, applicationId: string) {
  const { data, error } = await db
    .from("materials")
    .select("id, kind, body, model, created_at")
    .eq("user_id", userId)
    .eq("application_id", applicationId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const picked: Partial<Record<string, MaterialRow>> = {};
  for (const row of (data ?? []) as MaterialRow[]) {
    if (!picked[row.kind]) picked[row.kind] = row;
  }
  return picked;
}

async function saveMaterial(db: Db, userId: string, applicationId: string, kind: string, body: string, model: string) {
  const { data, error } = await db
    .from("materials")
    .insert({ user_id: userId, application_id: applicationId, kind, body, model })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function listEvents(db: Db, userId: string, applicationId: string) {
  const { data, error } = await db
    .from("events")
    .select("id, kind, from_status, to_status, note, created_at")
    .eq("user_id", userId)
    .eq("application_id", applicationId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as EventRow[];
}

async function loadProfile(db: Db, userId: string): Promise<Profile> {
  const { data, error } = await db.from("profiles").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return parseProfile(data ?? { user_id: userId });
}

export async function draftLetter(db: Db, userId: string, applicationId: string) {
  const application = await getApplication(db, userId, applicationId);
  if (!application) throw new Error("That application does not exist.");
  if (application.ad_text.trim().length < 40) {
    throw new Error("Paste the posting, or add a URL that can be read, before drafting a letter.");
  }
  const profile = await loadProfile(db, userId);
  const { letter, model } = await writeLetter(profile, {
    company: application.company,
    role: application.role,
    adText: application.ad_text,
  });
  const materialId = await saveMaterial(db, userId, applicationId, "letter", letter, model);

  if (application.status === "saved") {
    await db.from("applications").update({ status: "drafted" }).eq("user_id", userId).eq("id", applicationId);
    await recordEvent(db, { userId, applicationId, kind: "status", from: "saved", to: "drafted", note: "Letter drafted" });
  } else {
    await recordEvent(db, { userId, applicationId, kind: "drafted", note: "Letter drafted again" });
  }
  return { materialId };
}

export async function createApplication(db: Db, userId: string, input: ApplicationInput) {
  let company = input.company.trim();
  let role = input.role.trim();
  let adText = input.adText.trim();
  let ats: string | null = null;
  const jobUrl = input.jobUrl.trim();

  if (jobUrl && adText.length < 200) {
    const ad = await readAd(jobUrl);
    adText = ad.text || adText;
    company = company || ad.company;
    role = role || ad.title;
    ats = ad.ats;
  }

  if (!company) throw new Error("Add the company name.");
  if (!role) throw new Error("Add the role title.");
  if (adText.length < 40) throw new Error("Paste the posting, or use a URL that can be read.");

  const { data, error } = await db
    .from("applications")
    .insert({
      user_id: userId,
      company,
      role,
      job_url: jobUrl || null,
      ad_text: adText,
      ats,
      status: "saved",
      source: input.source,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505" && jobUrl) {
      const existing = await db
        .from("applications")
        .select("id")
        .eq("user_id", userId)
        .eq("job_url", jobUrl)
        .maybeSingle();
      if (existing.data?.id) return { id: existing.data.id as string, duplicate: true, draftError: null as string | null };
    }
    throw new Error(error.message);
  }

  const id = data.id as string;
  await recordEvent(db, { userId, applicationId: id, kind: "created", to: "saved", note: "Application saved" });

  let draftError: string | null = null;
  if (input.draft) {
    try {
      await draftLetter(db, userId, id);
    } catch (error) {
      draftError = error instanceof Error ? error.message : "The letter could not be drafted.";
    }
  }
  return { id, duplicate: false, draftError };
}

export async function updateApplication(
  db: Db,
  userId: string,
  id: string,
  patch: { status?: Status; notes?: string; company?: string; role?: string },
) {
  const current = await getApplication(db, userId, id);
  if (!current) throw new Error("That application does not exist.");

  const next: Record<string, string | null> = {};
  if (patch.company !== undefined) next.company = patch.company.trim();
  if (patch.role !== undefined) next.role = patch.role.trim();
  if (patch.notes !== undefined) next.notes = patch.notes;
  if (patch.status && patch.status !== current.status) {
    next.status = patch.status;
    if (patch.status === "applied" && !current.applied_at) next.applied_at = new Date().toISOString();
  }
  if (Object.keys(next).length === 0) return current;

  const { error } = await db.from("applications").update(next).eq("user_id", userId).eq("id", id);
  if (error) throw new Error(error.message);
  if (patch.status && patch.status !== current.status) {
    await recordEvent(db, {
      userId,
      applicationId: id,
      kind: "status",
      from: current.status,
      to: patch.status,
    });
  }
  return getApplication(db, userId, id);
}

export async function deleteApplication(db: Db, userId: string, id: string) {
  const { error } = await db.from("applications").delete().eq("user_id", userId).eq("id", id);
  if (error) throw new Error(error.message);
}

async function requireDraftable(db: Db, userId: string, applicationId: string) {
  const application = await getApplication(db, userId, applicationId);
  if (!application) throw new Error("That application does not exist.");
  if (application.ad_text.trim().length < 40) {
    throw new Error("Paste the posting, or add a URL that can be read, before drafting a letter.");
  }
  const profile = await loadProfile(db, userId);
  return { application, profile };
}

export async function rankApplication(db: Db, userId: string, applicationId: string) {
  const { application, profile } = await requireDraftable(db, userId, applicationId);
  const { evaluation, model } = await rankPosting(profile, {
    company: application.company,
    role: application.role,
    adText: application.ad_text,
  });
  const materialId = await saveMaterial(db, userId, applicationId, "evaluation", JSON.stringify(evaluation), model);
  await recordEvent(db, { userId, applicationId, kind: "ranked", note: evaluation.summary });
  return { materialId, evaluation };
}

export async function prepareApplication(db: Db, userId: string, applicationId: string) {
  const { application, profile } = await requireDraftable(db, userId, applicationId);
  const prepared = await prepareMaterials(profile, {
    company: application.company,
    role: application.role,
    adText: application.ad_text,
  });
  await saveMaterial(db, userId, applicationId, "evaluation", JSON.stringify(prepared.evaluation), prepared.model);
  const reason = blockedReason(prepared.evaluation);
  if (reason) {
    await recordEvent(db, { userId, applicationId, kind: "ranked", note: reason });
    return { blocked: reason, evaluation: prepared.evaluation };
  }
  if (prepared.cv.length >= 40) await saveMaterial(db, userId, applicationId, "cv", prepared.cv, prepared.model);
  if (prepared.letter.length >= 40) await saveMaterial(db, userId, applicationId, "letter", prepared.letter, prepared.model);
  if (application.status === "saved") {
    await db.from("applications").update({ status: "drafted" }).eq("user_id", userId).eq("id", applicationId);
    await recordEvent(db, { userId, applicationId, kind: "status", from: "saved", to: "drafted", note: "Application prepared" });
  } else {
    await recordEvent(db, { userId, applicationId, kind: "drafted", note: "Application prepared again" });
  }
  return { blocked: null as string | null, evaluation: prepared.evaluation };
}

export async function prepareInterview(db: Db, userId: string, applicationId: string) {
  const { application, profile } = await requireDraftable(db, userId, applicationId);
  const materials = await latestMaterials(db, userId, applicationId);
  const { prep, model } = await interviewPack(
    profile,
    { company: application.company, role: application.role, adText: application.ad_text },
    { cv: materials.cv?.body ?? "", letter: materials.letter?.body ?? "" },
  );
  const materialId = await saveMaterial(db, userId, applicationId, "interview", prep, model);
  await recordEvent(db, { userId, applicationId, kind: "interview-prep", note: "Interview pack prepared" });
  return { materialId };
}

export async function markAppliedByUrl(
  db: Db,
  userId: string,
  jobUrl: string,
  applicationId?: string | null,
) {
  const url = jobUrl.trim().split("#")[0];
  if (!url) throw new Error("Missing the job URL.");

  if (applicationId) {
    const existing = await getApplication(db, userId, applicationId);
    if (existing) {
      await updateApplication(db, userId, existing.id, { status: "applied" });
      return existing.id;
    }
  }

  const { data, error } = await db.from("applications").select("id").eq("user_id", userId).eq("job_url", url).maybeSingle();
  if (error) throw new Error(error.message);
  if (data?.id) {
    await updateApplication(db, userId, data.id as string, { status: "applied" });
    return data.id as string;
  }

  const host = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "Unknown company";
    }
  })();
  const created = await createApplication(db, userId, {
    company: host,
    role: "Application from extension",
    jobUrl: url,
    adText: `Submitted from the Chrome extension on ${url}`,
    source: "extension",
    draft: false,
  });
  await updateApplication(db, userId, created.id, { status: "applied" });
  return created.id;
}

export async function fillFromPage(
  db: Db,
  userId: string,
  input: { jobUrl: string; company: string; role: string; adText: string; fields: FillField[] },
) {
  const profile = await loadProfile(db, userId);
  const company = input.company.trim() || "Unknown company";
  const role = input.role.trim() || "Open role";
  let adText = input.adText.trim();
  if (adText.length < 40) {
    adText = [role, company, input.jobUrl, adText].filter(Boolean).join("\n\n").trim();
    if (adText.length < 40) adText = `${adText}\n\nSaved from the Job desk extension.`;
  }
  const { content, warning } = await answerFields(profile, { company, role, adText }, input.fields);

  const { isResumeField, loadResume } = await import("@/server/resume");
  const resumeFields = input.fields.filter((field) => isResumeField(field));
  let resume: Awaited<ReturnType<typeof loadResume>> = null;
  let fillWarning = warning;
  if (resumeFields.length) {
    resume = await loadResume(db, userId);
    if (resume) {
      for (const field of resumeFields) {
        content[field.fieldName] = resume.fileName;
      }
    } else {
      fillWarning = [warning, "No CV on your Job desk profile — upload one under Profile to auto-attach resumes."]
        .filter(Boolean)
        .join(" ");
    }
  }

  let applicationId: string | null = null;
  try {
    const created = await createApplication(db, userId, {
      company,
      role,
      jobUrl: input.jobUrl,
      adText,
      source: "extension",
      draft: false,
    });
    applicationId = created.id;
    const letter = Object.entries(content).find(([key, value]) => /cover|motivation|letter/.test(key) && value && value.length >= 40);
    if (letter?.[1]) await saveMaterial(db, userId, created.id, "letter", letter[1], "extension");
  } catch {
    const { data } = await db
      .from("applications")
      .select("id")
      .eq("user_id", userId)
      .eq("job_url", input.jobUrl.split("#")[0])
      .maybeSingle();
    applicationId = (data?.id as string | undefined) ?? null;
  }
  const apiBase = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3200";
  return {
    content,
    warning: fillWarning,
    resume: resume
      ? { fileName: resume.fileName, mimeType: resume.mimeType, base64: resume.base64 }
      : null,
    applicationId,
    applicationUrl: applicationId ? `${apiBase}/applications/${applicationId}` : null,
  };
}
