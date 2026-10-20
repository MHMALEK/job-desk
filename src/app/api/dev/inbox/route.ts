import { NextResponse } from "next/server";

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  let email = "";
  try {
    const body = (await request.json()) as { email?: string };
    email = String(body.email ?? "").trim().toLowerCase();
  } catch {
    return NextResponse.json({ error: "Send an email address." }, { status: 400 });
  }
  if (!email) return NextResponse.json({ error: "Send an email address." }, { status: 400 });

  const mailpit = process.env.MAILPIT_URL || "http://127.0.0.1:55324";
  const search = await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!search.ok) return NextResponse.json({ error: "The local inbox is not running." }, { status: 503 });
  const listed = (await search.json()) as { messages?: { ID: string; To?: { Address?: string }[] }[] };
  const match = (listed.messages ?? []).find((message) =>
    message.To?.some((recipient) => recipient.Address?.toLowerCase() === email),
  );
  if (!match) return NextResponse.json({ url: null });

  const detail = await fetch(`${mailpit}/api/v1/message/${match.ID}`, { signal: AbortSignal.timeout(5_000) });
  if (!detail.ok) return NextResponse.json({ error: "The local inbox is not running." }, { status: 503 });
  const message = (await detail.json()) as { Text?: string; HTML?: string };
  const text = `${message.Text ?? ""}\n${message.HTML ?? ""}`.replace(/&amp;/g, "&");
  const url = text.match(/https?:\/\/[^\s"'<>]+verify\?[^\s"'<>]+/)?.[0] ?? null;
  return NextResponse.json({ url });
}
