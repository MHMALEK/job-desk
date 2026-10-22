import { ApiError, handle, json } from "@/server/http";
import { deleteResume, loadResume, loadResumeMeta, saveResume } from "@/server/resume";

export const maxDuration = 60;

export function OPTIONS(request: Request) {
  return handle(request, async () => json(request, {}));
}

export function GET(request: Request) {
  return handle(request, async ({ db, userId }) => {
    const url = new URL(request.url);
    const download = url.searchParams.get("download") === "1";
    if (download) {
      const resume = await loadResume(db, userId);
      if (!resume) throw new ApiError(404, "No resume uploaded yet.");
      return json(request, resume);
    }
    const meta = await loadResumeMeta(db, userId);
    return json(request, { resume: meta });
  });
}

export function POST(request: Request) {
  return handle(request, async ({ db, userId }) => {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      throw new ApiError(400, "Upload multipart form data with a resume file.");
    }
    const form = await request.formData();
    const file = form.get("resume");
    if (!(file instanceof File) || file.size < 1) {
      throw new ApiError(400, "Choose a resume file (PDF or DOCX).");
    }
    if (file.size > 8 * 1024 * 1024) {
      throw new ApiError(400, "Resume must be under 8 MB.");
    }
    const mimeType = file.type || "application/octet-stream";
    if (!/pdf|msword|officedocument|plain|rtf/.test(mimeType) && !/\.(pdf|docx?|txt|rtf)$/i.test(file.name)) {
      throw new ApiError(400, "Upload a PDF, DOC, DOCX, or TXT resume.");
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const meta = await saveResume(db, userId, {
      fileName: file.name || "resume.pdf",
      mimeType,
      bytes,
    });
    return json(request, { resume: meta });
  });
}

export function DELETE(request: Request) {
  return handle(request, async ({ db, userId }) => {
    await deleteResume(db, userId);
    return json(request, { ok: true });
  });
}
