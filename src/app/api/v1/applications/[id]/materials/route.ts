import { ApiError, handle, json } from "@/server/http";
import { draftLetter, getApplication, latestLetter } from "@/server/applications";

type Params = { params: Promise<{ id: string }> };

export function OPTIONS(request: Request) {
  return handle(request, async () => json(request, {}));
}

export function POST(request: Request, { params }: Params) {
  return handle(request, async ({ db, userId }) => {
    const { id } = await params;
    const existing = await getApplication(db, userId, id);
    if (!existing) throw new ApiError(404, "That application does not exist.");
    try {
      const drafted = await draftLetter(db, userId, id);
      const letter = await latestLetter(db, userId, id);
      const application = await getApplication(db, userId, id);
      return json(request, {
        materialId: drafted.materialId,
        application: application ? { id: application.id, status: application.status } : null,
        letter: letter ? { id: letter.id, body: letter.body, model: letter.model } : null,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not draft a letter.";
      const status = message.includes("OPENROUTER_API_KEY") ? 503 : 400;
      throw new ApiError(status, message);
    }
  });
}
