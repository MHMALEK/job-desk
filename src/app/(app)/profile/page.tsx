import { ProfileForm } from "@/components/ProfileForm";
import { ResumeUpload } from "@/components/ResumeUpload";
import { requireUser } from "@/server/auth";
import { loadResumeMeta } from "@/server/resume";

export default async function ProfilePage() {
  const { db, profile, user } = await requireUser();
  const resume = await loadResumeMeta(db, user.id);
  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1 className="text-xl font-semibold tracking-tight">Profile</h1>
      <p className="mt-1 text-sm text-stone-500">
        Fill contact, experience, and skills completely — the extension maps every apply-form field from this profile with AI.
      </p>
      <ResumeUpload resume={resume} />
      <ProfileForm profile={profile} />
    </main>
  );
}
