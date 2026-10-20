import Link from "next/link";
import { signOut } from "@/app/actions";
import { requireUser } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-6 border-b border-stone-200 bg-[#f6f4ef]/95 px-5 backdrop-blur">
        <Link href="/" className="text-sm font-semibold tracking-tight">
          Job desk
        </Link>
        <nav className="flex gap-4 text-sm text-stone-600">
          <Link href="/" className="hover:text-stone-900">
            Applications
          </Link>
          <Link href="/profile" className="hover:text-stone-900">
            Profile
          </Link>
          <Link href="/settings" className="hover:text-stone-900">
            Settings
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-3 text-xs text-stone-500">
          <span>{user.email}</span>
          <form action={signOut}>
            <button className="underline hover:text-stone-900">Sign out</button>
          </form>
        </div>
      </header>
      {children}
    </div>
  );
}
