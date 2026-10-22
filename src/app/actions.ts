"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { createApplication, deleteApplication, draftLetter, prepareApplication, prepareInterview, rankApplication, updateApplication } from "@/server/applications";
import { savePosting, scrapePostings } from "@/server/scrape";
import { createToken, revokeToken } from "@/server/tokens";
import { ApplicationInputSchema, STATUSES, profileFromForm, type Status } from "@/lib/schema";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const db = await createClient();
  await db.auth.signOut();
  redirect("/login");
}

export async function saveProfile(formData: FormData) {
  const { db, user } = await requireUser();
  const profile = profileFromForm(formData, user.id);
  const { error } = await db.from("profiles").upsert({
    user_id: user.id,
    name: profile.name,
    email: profile.email,
    phone: profile.phone,
    linkedin: profile.linkedin,
    github: profile.github,
    website: profile.website,
    location: profile.location,
    headline: profile.headline,
    summary: profile.summary,
    experience: profile.experience,
    education: profile.education,
    skills: profile.skills,
  });
  if (error) return { error: error.message };
  revalidatePath("/profile");
  revalidatePath("/");
  return { ok: true };
}

export async function uploadResume(formData: FormData) {
  const { db, user } = await requireUser();
  const file = formData.get("resume");
  if (!(file instanceof File) || file.size < 1) return { error: "Choose a resume file (PDF or DOCX)." };
  if (file.size > 8 * 1024 * 1024) return { error: "Resume must be under 8 MB." };
  const mimeType = file.type || "application/octet-stream";
  if (!/pdf|msword|officedocument|plain|rtf/.test(mimeType) && !/\.(pdf|docx?|txt|rtf)$/i.test(file.name)) {
    return { error: "Upload a PDF, DOC, DOCX, or TXT resume." };
  }
  try {
    const { saveResume } = await import("@/server/resume");
    const meta = await saveResume(db, user.id, {
      fileName: file.name || "resume.pdf",
      mimeType,
      bytes: Buffer.from(await file.arrayBuffer()),
    });
    revalidatePath("/profile");
    return { ok: true, resume: meta };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not upload the resume." };
  }
}

export async function removeResume() {
  const { db, user } = await requireUser();
  try {
    const { deleteResume } = await import("@/server/resume");
    await deleteResume(db, user.id);
    revalidatePath("/profile");
    return { ok: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not remove the resume." };
  }
}

export async function saveApplication(formData: FormData) {
  const { db, user } = await requireUser();
  const parsed = ApplicationInputSchema.safeParse({
    company: formData.get("company"),
    role: formData.get("role"),
    jobUrl: formData.get("jobUrl"),
    adText: formData.get("adText"),
    source: "manual",
    draft: formData.get("draft") === "on",
  });
  if (!parsed.success) return { error: "Check the form and try again." };

  try {
    const result = await createApplication(db, user.id, parsed.data);
    const params = new URLSearchParams();
    if (result.duplicate) params.set("notice", "duplicate");
    else if (result.draftError) {
      params.set("notice", "draft");
      params.set("message", result.draftError);
    }
    const query = params.toString();
    redirect(query ? `/applications/${result.id}?${query}` : `/applications/${result.id}`);
  } catch (error) {
    if (typeof error === "object" && error && "digest" in error && String((error as { digest?: string }).digest).startsWith("NEXT_REDIRECT")) {
      throw error;
    }
    return { error: error instanceof Error ? error.message : "Could not save the application." };
  }
}

export async function draftAgain(applicationId: string) {
  const { db, user } = await requireUser();
  try {
    await draftLetter(db, user.id, applicationId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not draft a letter.";
    redirect(`/applications/${applicationId}?notice=draft&message=${encodeURIComponent(message)}`);
  }
  revalidatePath(`/applications/${applicationId}`);
  redirect(`/applications/${applicationId}`);
}

async function runModelAction(applicationId: string, work: () => Promise<string | null>) {
  try {
    const notice = await work();
    revalidatePath(`/applications/${applicationId}`);
    revalidatePath("/");
    if (notice) redirect(`/applications/${applicationId}?notice=work&message=${encodeURIComponent(notice)}`);
  } catch (error) {
    if (typeof error === "object" && error && "digest" in error && String((error as { digest?: string }).digest).startsWith("NEXT_REDIRECT")) {
      throw error;
    }
    const message = error instanceof Error ? error.message : "The model request failed.";
    redirect(`/applications/${applicationId}?notice=work&message=${encodeURIComponent(message)}`);
  }
  redirect(`/applications/${applicationId}`);
}

function rethrowRedirect(error: unknown) {
  if (typeof error === "object" && error && "digest" in error && String((error as { digest?: string }).digest).startsWith("NEXT_REDIRECT")) {
    throw error;
  }
}

export async function searchJobs(formData: FormData) {
  const { db, user } = await requireUser();
  try {
    const result = await scrapePostings(db, user.id, {
      query: String(formData.get("query") ?? ""),
      location: String(formData.get("location") ?? ""),
    });
    const problems = result.portals.filter((portal) => portal.error).map((portal) => `${portal.name}: ${portal.error}`);
    const summary = [`${result.added} new`];
    if (result.skipped.length) summary.push(`left out ${result.skipped.join(", ")}`);
    summary.push(...problems);
    redirect(`/search?notice=done&message=${encodeURIComponent(summary.join(" · ").slice(0, 700))}`);
  } catch (error) {
    rethrowRedirect(error);
    const message = error instanceof Error ? error.message : "The search failed.";
    redirect(`/search?notice=done&message=${encodeURIComponent(message)}`);
  }
}

export async function saveFound(postingId: string) {
  const { db, user } = await requireUser();
  try {
    const created = await savePosting(db, user.id, postingId);
    redirect(`/applications/${created.id}`);
  } catch (error) {
    rethrowRedirect(error);
    const message = error instanceof Error ? error.message : "Could not save that posting.";
    redirect(`/search?notice=done&message=${encodeURIComponent(message)}`);
  }
}

export async function rankThis(applicationId: string) {
  const { db, user } = await requireUser();
  await runModelAction(applicationId, async () => {
    await rankApplication(db, user.id, applicationId);
    return null;
  });
}

export async function prepareThis(applicationId: string) {
  const { db, user } = await requireUser();
  await runModelAction(applicationId, async () => {
    const result = await prepareApplication(db, user.id, applicationId);
    return result.blocked;
  });
}

export async function interviewThis(applicationId: string) {
  const { db, user } = await requireUser();
  await runModelAction(applicationId, async () => {
    await prepareInterview(db, user.id, applicationId);
    return null;
  });
}

export async function setStatus(applicationId: string, formData: FormData) {
  const { db, user } = await requireUser();
  const status = String(formData.get("status") ?? "");
  if (!STATUSES.includes(status as Status)) return;
  await updateApplication(db, user.id, applicationId, { status: status as Status });
  revalidatePath("/");
  revalidatePath(`/applications/${applicationId}`);
}

export async function saveNotes(applicationId: string, formData: FormData) {
  const { db, user } = await requireUser();
  await updateApplication(db, user.id, applicationId, { notes: String(formData.get("notes") ?? "") });
  revalidatePath(`/applications/${applicationId}`);
}

export async function removeApplication(applicationId: string) {
  const { db, user } = await requireUser();
  await deleteApplication(db, user.id, applicationId);
  redirect("/");
}

export async function issueToken(name: string) {
  const { db, user } = await requireUser();
  try {
    const token = await createToken(db, user.id, name);
    return { token };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not create a token." };
  }
}

export async function removeToken(id: string) {
  const { db, user } = await requireUser();
  await revokeToken(db, user.id, id);
  revalidatePath("/settings");
}
