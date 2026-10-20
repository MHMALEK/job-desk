import { ProfileForm } from "@/components/ProfileForm";
import { requireUser } from "@/server/auth";

export default async function ProfilePage() {
  const { profile } = await requireUser();
  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1 className="text-xl font-semibold tracking-tight">Profile</h1>
      <p className="mt-1 text-sm text-stone-500">
        Letters and the later form-fill use only what you put here. Leave a gap blank rather than guessing.
      </p>
      <ProfileForm profile={profile} />
    </main>
  );
}
