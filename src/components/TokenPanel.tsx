"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { issueToken, removeToken } from "@/app/actions";
import { buttonClass, inputClass, timeAgo } from "@/components/ui";

type TokenRow = {
  id: string;
  name: string;
  token_prefix: string;
  created_at: string;
  revoked_at: string | null;
};

export function TokenPanel({ tokens }: { tokens: TokenRow[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onCreate(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const result = await issueToken(name);
    setPending(false);
    if (result.error || !result.token) {
      setError(result.error ?? "Could not create a token.");
      return;
    }
    setSecret(result.token);
    setName("");
    router.refresh();
  }

  return (
    <div className="mt-6">
      <form onSubmit={onCreate} className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm text-stone-700">
          Token name
          <input value={name} onChange={(event) => setName(event.target.value)} required placeholder="Laptop extension" className={inputClass} />
        </label>
        <button className={buttonClass} disabled={pending}>
          {pending ? "Creating…" : "Create token"}
        </button>
      </form>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
      {secret && (
        <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <p>Copy this token now. It will not be shown again.</p>
          <code className="mt-2 block break-all font-mono text-xs">{secret}</code>
        </div>
      )}

      <ul className="mt-6 divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
        {tokens.length === 0 && <li className="px-4 py-6 text-sm text-stone-500">No tokens yet.</li>}
        {tokens.map((token) => (
          <li key={token.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <div className="min-w-0 flex-1">
              <div className="font-medium">{token.name}</div>
              <div className="text-xs text-stone-500">
                {token.token_prefix}… · {timeAgo(token.created_at)}
                {token.revoked_at ? " · revoked" : ""}
              </div>
            </div>
            {!token.revoked_at && (
              <button
                className="text-sm text-red-700 underline"
                onClick={async () => {
                  await removeToken(token.id);
                  router.refresh();
                }}
              >
                Revoke
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
