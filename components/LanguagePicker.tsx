"use client";

import { LANGUAGES } from "@/lib/languages";

// Tap-to-toggle language chips, used for caregivers (languages they speak) and seekers (their default languages).
export default function LanguagePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Languages">
      {LANGUAGES.map((l) => {
        const on = value.includes(l);
        return (
          <button key={l} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== l) : [...value, l])} className={`rounded-full border px-4 py-2 text-sm font-semibold ${on ? "border-[#107C65] bg-[#107C65] text-white" : "border-[#C9D6CC] bg-white text-[#26332B]"}`}>{l}</button>
        );
      })}
    </div>
  );
}
