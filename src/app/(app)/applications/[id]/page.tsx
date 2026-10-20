import Link from "next/link";
import { notFound } from "next/navigation";
import { draftAgain, removeApplication, saveNotes, setStatus } from "@/app/actions";
import { requireUser } from "@/server/auth";
import { getApplication, latestLetter, listEvents } from "@/server/applications";
import { STATUSES, statusLabel } from "@/lib/schema";
import { quietButton, timeAgo } from "@/components/ui";
import { ConfirmButton } from "@/components/ConfirmButton";

export default async function ApplicationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; message?: string }>;
}) {
  const { id } = await params;
  const { notice, message } = await searchParams;
  const { db, user } = await requireUser();
  const application = await getApplication(db, user.id, id);
  if (!application) notFound();
  const [letter, events] = await Promise.all([latestLetter(db, user.id, id), listEvents(db, user.id, id)]);

  return (
    <main className="mx-auto grid max-w-5xl gap-8 px-5 py-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <div>
        <p className="text-sm text-stone-500">{application.company}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{application.role}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-stone-500">
          <span>{statusLabel(application.status)}</span>
          {application.ats && <span className="uppercase">{application.ats}</span>}
          {application.source === "extension" && <span>From extension</span>}
          <span>Updated {timeAgo(application.updated_at)}</span>
          {application.job_url && (
            <a href={application.job_url} className="underline" target="_blank" rel="noreferrer">
              Open posting
            </a>
          )}
        </div>

        {notice === "duplicate" && (
          <p className="mt-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">This URL was already saved. Opened the existing application.</p>
        )}
        {(notice === "draft" || notice === "work") && (
          <p className="mt-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {message || "That step did not finish. You can try again from this page."}
          </p>
        )}

        <section className="mt-8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Cover letter</h2>
            <div className="flex gap-2">
              {letter && (
                <Link href={`/print/letter/${application.id}`} className={quietButton} target="_blank">
                  Print
                </Link>
              )}
              <form action={draftAgain.bind(null, application.id)}>
                <button className={quietButton}>{letter ? "Draft again" : "Draft letter"}</button>
              </form>
            </div>
          </div>
          {letter ? (
            <div className="mt-3 whitespace-pre-wrap rounded-xl border border-stone-200 bg-white p-5 text-sm leading-6 text-stone-800">{letter.body}</div>
          ) : (
            <p className="mt-3 text-sm text-stone-500">
              No letter yet. The extension fills contact fields from your profile. Add OPENROUTER_API_KEY on the server if you want letters drafted here.
            </p>
          )}
        </section>

        <section className="mt-8">
          <h2 className="text-sm font-semibold">Posting</h2>
          <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-xl border border-stone-200 bg-white p-4 text-xs leading-5 text-stone-700">
            {application.ad_text}
          </pre>
        </section>
      </div>

      <aside className="flex flex-col gap-6">
        <form key={application.updated_at} action={setStatus.bind(null, application.id)} className="rounded-xl border border-stone-200 bg-white p-4">
          <label className="text-sm font-semibold" htmlFor="status">
            Status
          </label>
          <select id="status" name="status" defaultValue={application.status} className="mt-2 w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-sm">
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {statusLabel(status)}
              </option>
            ))}
          </select>
          <button className="mt-3 text-sm underline">Save status</button>
        </form>

        <form action={saveNotes.bind(null, application.id)} className="rounded-xl border border-stone-200 bg-white p-4">
          <label className="text-sm font-semibold" htmlFor="notes">
            Notes
          </label>
          <textarea id="notes" name="notes" rows={5} defaultValue={application.notes} className="mt-2 w-full rounded-md border border-stone-300 px-2 py-2 text-sm" />
          <button className="mt-3 text-sm underline">Save notes</button>
        </form>

        <section>
          <h2 className="text-sm font-semibold">History</h2>
          <ul className="mt-2 space-y-2 text-xs text-stone-600">
            {events.map((event) => (
              <li key={event.id}>
                <span className="text-stone-800">
                  {event.from_status && event.to_status
                    ? `${statusLabel(event.from_status)} → ${statusLabel(event.to_status)}`
                    : event.note || event.kind}
                </span>
                <div className="text-stone-400">{timeAgo(event.created_at)}</div>
              </li>
            ))}
          </ul>
        </section>

        <form action={removeApplication.bind(null, application.id)}>
          <ConfirmButton message={`Delete the ${application.company} application?`} className="text-sm text-red-700 underline">
            Delete application
          </ConfirmButton>
        </form>
      </aside>
    </main>
  );
}
