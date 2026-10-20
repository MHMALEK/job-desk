import { requireUser } from "@/server/auth";
import { listTokens } from "@/server/tokens";
import { TokenPanel } from "@/components/TokenPanel";

export default async function SettingsPage() {
  const { db, user } = await requireUser();
  const tokens = await listTokens(db, user.id);
  const apiReady = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
      <p className="mt-1 text-sm text-stone-500">
        The website uses your sign-in. A token is for the Chrome extension and, later, a phone. The model key stays on the server.
      </p>
      {!apiReady && (
        <p className="mt-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Add SUPABASE_SERVICE_ROLE_KEY before a token can call the API.
        </p>
      )}
      <TokenPanel tokens={tokens} />
    </main>
  );
}
