import Link from "next/link";
import { requireUser } from "@/server/auth";
import { listApplications } from "@/server/applications";
import { STATUSES, statusLabel } from "@/lib/schema";
import { timeAgo } from "@/components/ui";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const active = STATUSES.find((item) => item === status) ?? null;
  const { db, user } = await requireUser();
  const applications = await listApplications(db, user.id);
  const visible = active ? applications.filter((item) => item.status === active) : applications;
  const counts = Object.fromEntries(STATUSES.map((item) => [item, applications.filter((row) => row.status === item).length]));

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Applications</h1>
          <p className="mt-1 text-sm text-stone-500">
            {applications.length} {applications.length === 1 ? "application" : "applications"}. Fill forms with the Chrome extension; they land here when you submit.
          </p>
        </div>
        <Link href="/applications/new" className="rounded-md bg-[#1f4d3a] px-3 py-2 text-sm font-medium text-white hover:bg-[#173b2c]">
          Add a job
        </Link>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Filter href="/" label="All" count={applications.length} current={!active} />
        {STATUSES.map((item) => (
          <Filter key={item} href={`/?status=${encodeURIComponent(item)}`} label={statusLabel(item)} count={counts[item] ?? 0} current={active === item} />
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-600">
          {applications.length === 0
            ? "No applications yet. Add a job URL or paste the posting."
            : `Nothing marked ${statusLabel(active ?? "saved").toLowerCase()}.`}
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {visible.map((item) => (
            <li key={item.id}>
              <Link href={`/applications/${item.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-stone-50">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{item.role || "Untitled role"}</div>
                  <div className="truncate text-sm text-stone-600">{item.company}</div>
                </div>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-700">{statusLabel(item.status)}</span>
                <span className="text-xs text-stone-400">{timeAgo(item.updated_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function Filter({ href, label, count, current }: { href: string; label: string; count: number; current: boolean }) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-3 py-1 text-xs ${current ? "border-[#1f4d3a] bg-[#1f4d3a] text-white" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"}`}
    >
      {label} {count}
    </Link>
  );
}
