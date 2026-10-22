export function cleanLetter(text: string) {
  return text.replace(/^```(?:\w+)?\s*/i, "").replace(/\s*```$/i, "").trim();
}

export async function complete(
  messages: { role: "system" | "user"; content: string }[],
  options?: { temperature?: number; timeoutMs?: number; model?: string },
) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    throw new Error("Add OPENROUTER_API_KEY on the server to draft a letter.");
  }
  const model =
    options?.model ||
    process.env.OPENROUTER_MODEL ||
    "anthropic/claude-sonnet-5.5";
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:3200",
      "X-Title": "Job desk",
    },
    body: JSON.stringify({ model, messages, temperature: options?.temperature ?? 0.4 }),
    signal: AbortSignal.timeout(options?.timeoutMs ?? 90_000),
  });
  if (!response.ok) {
    throw new Error(`The model request failed (${response.status}).`);
  }
  const payload = (await response.json()) as {
    choices?: { message?: { content?: string | { text?: string }[] } }[];
  };
  const content = payload.choices?.[0]?.message?.content;
  const text = cleanLetter(typeof content === "string" ? content : content?.map((part) => part.text ?? "").join("\n") ?? "");
  if (!text) throw new Error("The model returned an empty response.");
  return { text, model };
}
