import { ApiError, handle, json } from "@/server/http";
import { ApplicationInputSchema } from "@/lib/schema";
import { createApplication, listApplications } from "@/server/applications";

export function OPTIONS(request: Request) {
  return handle(request, async () => json(request, {}));
}

export function GET(request: Request) {
  return handle(request, async ({ db, userId }) => {
    const applications = await listApplications(db, userId);
    return json(request, {
      applications: applications.map((item) => ({
        id: item.id,
        company: item.company,
        role: item.role,
        jobUrl: item.job_url,
        ats: item.ats,
        status: item.status,
        source: item.source,
        appliedAt: item.applied_at,
        updatedAt: item.updated_at,
      })),
    });
  });
}

export async function POST(request: Request) {
  return handle(request, async ({ db, userId }) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Send a JSON body.");
    }
    const parsed = ApplicationInputSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Check company, role, jobUrl, adText, source, and draft.");
    try {
      const result = await createApplication(db, userId, parsed.data);
      return json(
        request,
        { id: result.id, duplicate: result.duplicate, draftError: result.draftError },
        result.duplicate ? 200 : 201,
      );
    } catch (error) {
      throw new ApiError(400, error instanceof Error ? error.message : "Could not save the application.");
    }
  });
}
