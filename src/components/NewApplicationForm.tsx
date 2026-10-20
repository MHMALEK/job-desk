"use client";

import { useState } from "react";
import { saveApplication } from "@/app/actions";
import { buttonClass, inputClass } from "@/components/ui";

export function NewApplicationForm() {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(formData: FormData) {
    setPending(true);
    setError("");
    const result = await saveApplication(formData);
    if (result?.error) {
      setError(result.error);
      setPending(false);
    }
  }

  return (
    <form action={onSubmit} className="mt-6 flex flex-col gap-4">
      <Field label="Job URL" name="jobUrl" placeholder="https://boards.greenhouse.io/…" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company" name="company" />
        <Field label="Role" name="role" />
      </div>
      <label className="flex flex-col gap-1 text-sm text-stone-700">
        Posting
        <textarea name="adText" rows={10} className={inputClass} placeholder="Paste the posting if the URL cannot be read." />
      </label>
      <label className="flex items-center gap-2 text-sm text-stone-700">
        <input type="checkbox" name="draft" defaultChecked className="accent-[#1f4d3a]" />
        Draft a cover letter
      </label>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button className={`${buttonClass} self-start`} disabled={pending}>
        {pending ? "Saving…" : "Save application"}
      </button>
    </form>
  );
}

function Field({ label, name, placeholder }: { label: string; name: string; placeholder?: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm text-stone-700">
      {label}
      <input name={name} placeholder={placeholder} className={inputClass} />
    </label>
  );
}
