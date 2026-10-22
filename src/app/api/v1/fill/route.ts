import { z } from "zod";
import { ApiError, handle, json } from "@/server/http";
import { fillFromPage } from "@/server/applications";

export const maxDuration = 120;

const Body = z.object({
  jobUrl: z.string().trim().default(""),
  jobData: z
    .object({
      jobTitle: z.string().optional(),
      company: z.string().optional(),
      jobDescription: z.string().optional(),
    })
    .default({}),
  fieldsToFill: z
    .array(
      z.object({
        fieldName: z.string(),
        fieldType: z.string().optional(),
        label: z.string().optional(),
        options: z.array(z.string()).optional(),
      }),
    )
    .default([]),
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
    if (!parsed.success) throw new ApiError(400, "Send the job and the fields to fill.");
    try {
      const result = await fillFromPage(db, userId, {
        jobUrl: parsed.data.jobUrl,
        company: parsed.data.jobData.company ?? "",
        role: parsed.data.jobData.jobTitle ?? "",
        adText: parsed.data.jobData.jobDescription ?? "",
        fields: parsed.data.fieldsToFill,
      });
      return json(request, result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not fill this application.";
      const status = message.includes("OPENROUTER_API_KEY") ? 503 : 400;
      throw new ApiError(status, message);
    }
  });
}
