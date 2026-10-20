import { createHash, randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

type Db = SupabaseClient;

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createToken(db: Db, userId: string, name: string) {
  const label = name.trim();
  if (!label) throw new Error("Name the token.");
  const secret = `jd_${randomBytes(32).toString("base64url")}`;
  const { error } = await db.from("api_tokens").insert({
    user_id: userId,
    name: label,
    token_hash: hashToken(secret),
    token_prefix: secret.slice(0, 10),
  });
  if (error) throw new Error(error.message);
  return secret;
}

export async function listTokens(db: Db, userId: string) {
  const { data, error } = await db
    .from("api_tokens")
    .select("id, name, token_prefix, created_at, revoked_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function revokeToken(db: Db, userId: string, id: string) {
  const { error } = await db
    .from("api_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("id", id)
    .is("revoked_at", null);
  if (error) throw new Error(error.message);
}

export async function userIdForToken(db: Db, token: string) {
  const { data, error } = await db
    .from("api_tokens")
    .select("user_id, revoked_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (error || !data || data.revoked_at) return null;
  return data.user_id as string;
}
