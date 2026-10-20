import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseProfile, type Profile } from "@/lib/schema";

export const requireUser = cache(async () => {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await db.from("profiles").select("*").eq("user_id", user.id).maybeSingle();
  let profile: Profile;
  if (!data) {
    const created = parseProfile({ user_id: user.id, email: user.email ?? "" });
    await db.from("profiles").insert({ ...created, user_id: user.id });
    profile = created;
  } else {
    profile = parseProfile(data);
  }

  return { db, user, profile };
});
