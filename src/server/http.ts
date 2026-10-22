import { NextResponse } from "next/server";
import { createAdmin } from "@/lib/supabase/admin";
import { userIdForToken } from "@/server/tokens";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function corsHeaders(request: Request) {
  const origin = request.headers.get("origin");
  const allowed = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const headers = new Headers();
  if (origin && allowed.includes(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    headers.set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    headers.set("Vary", "Origin");
  }
  return headers;
}

export function json(request: Request, body: unknown, status = 200) {
  const headers = corsHeaders(request);
  headers.set("Content-Type", "application/json");
  return new NextResponse(JSON.stringify(body), { status, headers });
}

export function preflight(request: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function handle(request: Request, run: (ctx: { userId: string; db: ReturnType<typeof createAdmin> }) => Promise<NextResponse>) {
  if (request.method === "OPTIONS") return preflight(request);
  try {
    const header = request.headers.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) throw new ApiError(401, "Missing bearer token.");
    const db = createAdmin();
    const userId = await userIdForToken(db, token);
    if (!userId) throw new ApiError(401, "Invalid token.");
    return await run({ userId, db });
  } catch (error) {
    if (error instanceof ApiError) return json(request, { error: error.message }, error.status);
    const message = error instanceof Error ? error.message : "Something went wrong.";
    const status = message.includes("SUPABASE_SERVICE_ROLE_KEY") ? 503 : 500;
    return json(request, { error: status === 500 ? "Something went wrong." : message }, status);
  }
}
