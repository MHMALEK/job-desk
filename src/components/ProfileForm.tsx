"use client";

import { useState } from "react";
import { saveProfile } from "@/app/actions";
import type { Experience, Profile } from "@/lib/schema";
import { buttonClass, inputClass } from "@/components/ui";

const emptyJob = (): Experience => ({ role: "", company: "", start: "", end: "", bullets: [] });

export function ProfileForm({ profile }: { profile: Profile }) {
  const [experience, setExperience] = useState<Experience[]>(profile.experience.length ? profile.experience : [emptyJob()]);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(formData: FormData) {
    setPending(true);
    setMessage("");
    formData.set("experience", JSON.stringify(experience));
    const result = await saveProfile(formData);
    setPending(false);
    setMessage(result?.error ?? "Saved.");
  }

  return (
    <form action={onSubmit} className="mt-6 flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" defaultValue={profile.name} />
        <Field label="Headline" name="headline" defaultValue={profile.headline} />
        <Field label="Email" name="email" defaultValue={profile.email} />
        <Field label="Phone" name="phone" defaultValue={profile.phone} />
        <Field label="Location" name="location" defaultValue={profile.location} />
        <Field label="LinkedIn" name="linkedin" defaultValue={profile.linkedin} />
        <Field label="GitHub" name="github" defaultValue={profile.github} />
        <Field label="Website" name="website" defaultValue={profile.website} />
      </div>
      <label className="flex flex-col gap-1 text-sm text-stone-700">
        Summary
        <textarea name="summary" rows={4} defaultValue={profile.summary} className={inputClass} />
      </label>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Experience</h2>
        <button type="button" className="text-sm underline" onClick={() => setExperience((jobs) => [...jobs, emptyJob()])}>
          Add a role
        </button>
      </div>
      {experience.map((job, index) => (
        <fieldset key={index} className="rounded-xl border border-stone-200 bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Role" value={job.role} onChange={(role) => update(index, { role })} />
            <Field label="Company" value={job.company} onChange={(company) => update(index, { company })} />
            <Field label="Start" value={job.start} onChange={(start) => update(index, { start })} />
            <Field label="End" value={job.end} onChange={(end) => update(index, { end })} />
          </div>
          <label className="mt-3 flex flex-col gap-1 text-sm text-stone-700">
            What you did, one line each
            <textarea
              rows={4}
              value={job.bullets.join("\n")}
              onChange={(event) => update(index, { bullets: event.target.value.split("\n") })}
              className={inputClass}
            />
          </label>
          {experience.length > 1 && (
            <button type="button" className="mt-2 text-xs text-stone-500 underline" onClick={() => setExperience((jobs) => jobs.filter((_, item) => item !== index))}>
              Remove
            </button>
          )}
        </fieldset>
      ))}

      <label className="flex flex-col gap-1 text-sm text-stone-700">
        Skills, one per line
        <textarea name="skills" rows={4} defaultValue={profile.skills.join("\n")} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm text-stone-700">
        Education, one per line
        <textarea name="education" rows={3} defaultValue={profile.education.join("\n")} className={inputClass} />
      </label>

      {message && <p className={`text-sm ${message === "Saved." ? "text-stone-600" : "text-red-700"}`}>{message}</p>}
      <button className={`${buttonClass} self-start`} disabled={pending}>
        {pending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );

  function update(index: number, patch: Partial<Experience>) {
    setExperience((jobs) => jobs.map((job, item) => (item === index ? { ...job, ...patch } : job)));
  }
}

function Field({
  label,
  name,
  defaultValue,
  value,
  onChange,
}: {
  label: string;
  name?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm text-stone-700">
      {label}
      <input
        name={name}
        defaultValue={onChange ? undefined : defaultValue}
        value={onChange ? value : undefined}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
        className={inputClass}
      />
    </label>
  );
}
