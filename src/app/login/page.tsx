"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");

  async function sendLink(event: React.FormEvent) {
    event.preventDefault();
    setState("sending");
    setLink("");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setState("error");
      setMessage(error.message);
      return;
    }
    setState("sent");
    const local = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    if (!local) return;
    const response = await fetch("/api/dev/inbox", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const payload = (await response.json()) as { url?: string | null };
    if (payload.url) setLink(payload.url);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6">
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-stone-500">Job desk</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-2 text-sm text-stone-600">
        While this app is running on your machine, the sign-in link stays here. It is not sent to Gmail.
      </p>
      <form onSubmit={sendLink} className="mt-6 flex flex-col gap-3">
        <label className="text-sm text-stone-700" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-stone-800"
        />
        <button
          type="submit"
          disabled={state === "sending" || state === "sent"}
          className="rounded-md bg-[#1f4d3a] px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {state === "sending" ? "Sending…" : state === "sent" ? "Check your email" : "Send magic link"}
        </button>
        {state === "error" && <p className="text-sm text-red-700">{message}</p>}
        {state === "sent" && !link && <p className="text-sm text-stone-600">Open the link in this browser to finish signing in.</p>}
        {link && (
          <a href={link} className="text-sm font-medium text-[#1f4d3a] underline">
            Open the sign-in link
          </a>
        )}
      </form>
    </main>
  );
}
