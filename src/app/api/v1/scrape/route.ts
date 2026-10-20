import { z } from "zod";
import { ApiError, handle, json } from "@/server/http";
import { scrapePostings } from "@/server/scrape";
import { parseProfile } from "@/lib/schema";

export const maxDuration = 120;

const Body = z.object({
  query: z.string().optional(),
  location: z.string().optional(),
});

export function OPTIONS(request: Request) {
  return handle(request, async () => json(request, {}));
}

export function POST(request: Request) {
  return handle(request, async ({ db, userId }) => {
    let body: unknown = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const parsed = Body.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Send a query and a location.");
    const { data } = await db.from("profiles").select("*").eq("user_id", userId).maybeSingle();
    const profile = parseProfile(data ?? { user_id: userId });
    try {
      const result = await scrapePostings(db, userId, {
        query: parsed.data.query?.trim() || profile.headline || profile.skills[0] || "",
        location: parsed.data.location?.trim() || profile.location || "",
      });
      return json(request, result);
    } catch (error) {
      throw new ApiError(400, error instanceof Error ? error.message : "The search failed.");
    }
  });
}
