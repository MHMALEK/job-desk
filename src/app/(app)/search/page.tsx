import { saveFound, searchJobs } from "@/app/actions";
import { quietButton } from "@/components/ui";
import { requireUser } from "@/server/auth";
import { listPostings } from "@/server/scrape";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ notice?: string; message?: string }> }) {
  const { notice, message } = await searchParams;
  const { db, user, profile } = await requireUser();
  const postings = await listPostings(db, user.id);
  const query = profile.headline || profile.skills[0] || "";
  const location = profile.location || "";

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <h1 className="text-xl font-semibold tracking-tight">Search</h1>
      <p className="mt-1 max-w-2xl text-sm text-stone-500">
        This runs the portal programs from ai-job-search. Danish boards stay off until their skill file says enabled. LinkedIn is limited to 10 postings from the last 14 days.
      </p>

      <form action={searchJobs} className="mt-6 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          Role or keyword
          <input name="query" defaultValue={query} required className="mt-1 block w-64 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm" />
        </label>
        <label className="text-sm">
          Location
          <input name="location" defaultValue={location} placeholder="Amsterdam or Remote" className="mt-1 block w-64 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm" />
        </label>
        <button className="rounded-md bg-[#1f4d3a] px-3 py-2 text-sm font-medium text-white hover:bg-[#173b2c]">Search</button>
      </form>

      {notice === "done" && message && <p className="mt-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">{message}</p>}

      {postings.length === 0 ? (
        <p className="mt-8 text-sm text-stone-500">No new postings yet.</p>
      ) : (
        <ul className="mt-6 divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {postings.map((posting) => (
            <li key={posting.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{posting.role}</div>
                <div className="truncate text-sm text-stone-600">
                  {posting.company}
                  {posting.location ? ` · ${posting.location}` : ""}
                  {posting.posted_on ? ` · ${posting.posted_on}` : ""}
                </div>
                <a href={posting.job_url} className="text-xs text-stone-500 underline" target="_blank" rel="noreferrer">
                  {posting.portal}
                </a>
              </div>
              <form action={saveFound.bind(null, posting.id)}>
                <button className={quietButton}>Save</button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
