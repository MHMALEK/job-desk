import { z } from "zod";
import { ApiError, handle, json } from "@/server/http";
import { markAppliedByUrl } from "@/server/applications";

const Body = z.object({
  jobUrl: z.string().trim().min(1),
  applicationId: z.string().uuid().optional(),
});

export function OPTIONS(request: Request) {
  return handle(request, async () => json(request, {}));
}

export function POST(request: Request) {
  return handle(request, async ({ db, userId }) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Send a JSON body.");
    }
    const parsed = Body.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Send the job URL.");
    try {
      const id = await markAppliedByUrl(db, userId, parsed.data.jobUrl, parsed.data.applicationId);
      return json(request, { id, status: "applied" });
    } catch (error) {
      throw new ApiError(400, error instanceof Error ? error.message : "Could not mark the application as applied.");
    }
  });
}
