"use client";

import { useState } from "react";
import type { Service } from "@/lib/supabase";
import { CATEGORY_TITLE, SERVICE_CATEGORIES, presetsFor, type OptCategory } from "@/lib/options";

export type OptDraft = Record<string, { label: string; extra: string }[]>;

// Used while creating a listing: pick what you offer and an extra hourly price for each. Saved with the listing.
export default function OptionPicker({ service, value, onChange }: { service: Service; value: OptDraft; onChange: (v: OptDraft) => void }) {
  const cats = SERVICE_CATEGORIES[service] ?? [];
  const [custom, setCustom] = useState<Record<string, string>>({});
  const add = (cat: OptCategory, label: string) => {
    const l = label.trim().slice(0, 60);
    const mine = value[cat] ?? [];
    if (!l || mine.some((m) => m.label.toLowerCase() === l.toLowerCase())) return;
    onChange({ ...value, [cat]: [...mine, { label: l, extra: "0" }] });
  };
  const setExtra = (cat: string, label: string, extra: string) => onChange({ ...value, [cat]: (value[cat] ?? []).map((m) => (m.label === label ? { ...m, extra: extra.replace(/[^\d.]/g, "") } : m)) });
  const remove = (cat: string, label: string) => onChange({ ...value, [cat]: (value[cat] ?? []).filter((m) => m.label !== label) });
  return (
    <div className="mt-4 grid gap-5">
      {cats.map((cat) => {
        const mine = value[cat] ?? [];
        const left = presetsFor(cat, service).filter((p) => !mine.some((m) => m.label === p));
        return (
          <div key={cat}>
            <p className="font-bold">{CATEGORY_TITLE[cat]}</p>
            {mine.length > 0 && (
              <ul className="mt-2 grid gap-2">
                {mine.map((r) => (
                  <li key={r.label} className="flex flex-wrap items-center gap-2 rounded-xl bg-[#F3F7F3] px-3 py-2">
                    <span className="flex-1 font-semibold">{r.label}</span>
                    <span className="flex items-center gap-1 text-sm">+$<input className="w-16 rounded-lg border border-[#C9D6CC] bg-white px-2 py-1" inputMode="decimal" value={r.extra} onChange={(e) => setExtra(cat, r.label, e.target.value)} />/hr</span>
                    <button type="button" onClick={() => remove(cat, r.label)} className="text-sm font-semibold text-red-700">Remove</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              {left.map((p) => <button key={p} type="button" onClick={() => add(cat, p)} className="rounded-full border border-[#C9D6CC] px-3 py-1.5 text-sm font-semibold">+ {p}</button>)}
            </div>
            <div className="mt-2 flex gap-2">
              <input className="w-48 rounded-lg border border-[#C9D6CC] bg-white px-3 py-1.5 text-sm" placeholder="Add your own" maxLength={60} value={custom[cat] ?? ""} onChange={(e) => setCustom((c) => ({ ...c, [cat]: e.target.value }))} />
              <button type="button" onClick={() => { add(cat, custom[cat] ?? ""); setCustom((c) => ({ ...c, [cat]: "" })); }} className="rounded-lg border border-[#107C65] px-3 py-1.5 text-sm font-semibold text-[#107C65]">Add</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
