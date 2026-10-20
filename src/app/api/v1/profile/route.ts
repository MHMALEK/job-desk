import { ApiError, handle, json } from "@/server/http";
import { parseProfile } from "@/lib/schema";

export function OPTIONS(request: Request) {
  return handle(request, async () => json(request, {}));
}

export function GET(request: Request) {
  return handle(request, async ({ db, userId }) => {
    const { data, error } = await db.from("profiles").select("*").eq("user_id", userId).maybeSingle();
    if (error) throw new ApiError(500, error.message);
    const profile = parseProfile(data ?? { user_id: userId });
    return json(request, {
      profile: {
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
      },
    });
  });
}
