"use client";

import { useState } from "react";
import { removeResume, uploadResume } from "@/app/actions";
import { buttonClass, inputClass } from "@/components/ui";

export function ResumeUpload({
  resume,
}: {
  resume: { fileName: string; mimeType: string; size: number } | null;
}) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [current, setCurrent] = useState(resume);

  async function onUpload(formData: FormData) {
    setPending(true);
    setMessage("");
    const result = await uploadResume(formData);
    setPending(false);
    if (result.error) {
      setMessage(result.error);
      return;
    }
    setCurrent(result.resume ?? null);
    setMessage("Resume saved — the extension will attach it on apply forms.");
  }

  async function onRemove() {
    setPending(true);
    setMessage("");
    const result = await removeResume();
    setPending(false);
    if (result.error) {
      setMessage(result.error);
      return;
    }
    setCurrent(null);
    setMessage("Resume removed.");
  }

  return (
    <section className="mt-8 rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-stone-900">Resume / CV file</h2>
      <p className="mt-1 text-sm text-stone-600">
        Upload once. Job desk fills text fields with AI from your profile and attaches this file to resume upload inputs.
      </p>
      {current ? (
        <p className="mt-3 text-sm text-stone-800">
          On file: <span className="font-medium">{current.fileName}</span>
          {current.size ? ` (${Math.round(current.size / 1024)} KB)` : ""}
        </p>
      ) : (
        <p className="mt-3 text-sm text-amber-800">No resume uploaded yet.</p>
      )}
      <form action={onUpload} className="mt-3 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm text-stone-700">
          Choose file
          <input name="resume" type="file" accept=".pdf,.doc,.docx,.txt,.rtf,application/pdf" className={inputClass} required />
        </label>
        <button className={buttonClass} disabled={pending}>
          {pending ? "Uploading…" : "Upload resume"}
        </button>
        {current && (
          <button type="button" className="text-sm text-stone-500 underline" disabled={pending} onClick={onRemove}>
            Remove
          </button>
        )}
      </form>
      {message && <p className="mt-2 text-sm text-stone-600">{message}</p>}
    </section>
  );
}
