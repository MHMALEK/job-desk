import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { getApplication, latestLetter } from "@/server/applications";
import { PrintBar } from "@/components/PrintBar";

export default async function PrintLetterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, user, profile } = await requireUser();
  const application = await getApplication(db, user.id, id);
  if (!application) notFound();
  const letter = await latestLetter(db, user.id, id);
  if (!letter) notFound();

  return (
    <main className="mx-auto max-w-[720px] bg-white px-10 py-12 text-stone-900">
      <PrintBar />
      <header className="border-b border-stone-200 pb-4">
        <h1 className="text-xl font-semibold">{profile.name || "Cover letter"}</h1>
        <p className="mt-1 text-sm text-stone-600">
          {[profile.email, profile.phone, profile.location].filter(Boolean).join(" · ")}
        </p>
      </header>
      <p className="mt-6 text-sm text-stone-600">
        {application.role}
        {application.company ? ` · ${application.company}` : ""}
      </p>
      <article className="mt-4 whitespace-pre-wrap text-[15px] leading-7">{letter.body}</article>
    </main>
  );
}
