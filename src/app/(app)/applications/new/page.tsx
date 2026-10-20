import { NewApplicationForm } from "@/components/NewApplicationForm";

export default function NewApplicationPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1 className="text-xl font-semibold tracking-tight">Add a job</h1>
      <p className="mt-1 text-sm text-stone-500">
        Paste a posting, or give a Greenhouse, Lever, or Ashby URL and the text will be read for you. Other pages are read when they include the posting in the HTML.
      </p>
      <NewApplicationForm />
    </main>
  );
}
