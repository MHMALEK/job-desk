import { ApiError, handle, json } from "@/server/http";
import { prepareApplication } from "@/server/applications";

export const maxDuration = 120;

type Params = { params: Promise<{ id: string }> };

export function OPTIONS(request: Request) {
  return handle(request, async () => json(request, {}));
}

export function POST(request: Request, { params }: Params) {
  return handle(request, async ({ db, userId }) => {
    const { id } = await params;
    try {
      const result = await prepareApplication(db, userId, id);
      return json(request, result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not prepare this application.";
      const status = message.includes("OPENROUTER_API_KEY") ? 503 : message.includes("does not exist") ? 404 : 400;
      throw new ApiError(status, message);
    }
  });
}
