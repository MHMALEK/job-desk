import { z } from "zod";
import { ApiError, handle, json } from "@/server/http";
import { STATUSES } from "@/lib/schema";
import { getApplication, latestLetter, updateApplication } from "@/server/applications";

const PatchSchema = z.object({
  status: z.enum(STATUSES).optional(),
  notes: z.string().optional(),
  company: z.string().optional(),
  role: z.string().optional(),
});

type Params = { params: Promise<{ id: string }> };

export function OPTIONS(request: Request) {
  return handle(request, async () => json(request, {}));
}

export function GET(request: Request, { params }: Params) {
  return handle(request, async ({ db, userId }) => {
    const { id } = await params;
    const application = await getApplication(db, userId, id);
    if (!application) throw new ApiError(404, "That application does not exist.");
    const letter = await latestLetter(db, userId, id);
    return json(request, {
      application: {
        id: application.id,
        company: application.company,
        role: application.role,
        jobUrl: application.job_url,
        adText: application.ad_text,
        ats: application.ats,
        status: application.status,
        source: application.source,
        notes: application.notes,
        appliedAt: application.applied_at,
        updatedAt: application.updated_at,
      },
      letter: letter ? { id: letter.id, body: letter.body, model: letter.model, createdAt: letter.created_at } : null,
    });
  });
}

export function PATCH(request: Request, { params }: Params) {
  return handle(request, async ({ db, userId }) => {
    const { id } = await params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Send a JSON body.");
    }
    const parsed = PatchSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Check status, notes, company, and role.");
    try {
      const application = await updateApplication(db, userId, id, parsed.data);
      if (!application) throw new ApiError(404, "That application does not exist.");
      return json(request, { id: application.id, status: application.status });
    } catch (error) {
      throw new ApiError(400, error instanceof Error ? error.message : "Could not update the application.");
    }
  });
}
