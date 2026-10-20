import { handle, json } from "@/server/http";
import { listPostings } from "@/server/scrape";

export function OPTIONS(request: Request) {
  return handle(request, async () => json(request, {}));
}

export function GET(request: Request) {
  return handle(request, async ({ db, userId }) => {
    const postings = await listPostings(db, userId);
    return json(request, { postings });
  });
}
