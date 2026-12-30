"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase, type Service } from "@/lib/supabase";
import { CATEGORY_TITLE, SERVICE_CATEGORIES, presetsFor, type ListingOption, type OptCategory } from "@/lib/options";

// Caregiver sets what they offer (pet types, pet services, care types, ages) and a separate extra price for each.
export default function ListingOptionsEditor({ listingId, service }: { listingId: string; service: Service }) {
  const cats = SERVICE_CATEGORIES[service] ?? [];
  const [rows, setRows] = useState<ListingOption[]>([]);
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const { data } = await supabase.from("listing_options").select("id, listing_id, category, label, extra_hourly").eq("listing_id", listingId).order("created_at");
    setRows(((data ?? []) as ListingOption[]).map((r) => ({ ...r, extra_hourly: Number(r.extra_hourly) })));
  }, [listingId]);
  useEffect(() => { load(); }, [load]);
  if (!cats.length) return null;

  async function add(cat: OptCategory, label: string) {
    const l = label.trim().slice(0, 60);
    if (!l || rows.some((r) => r.category === cat && r.label.toLowerCase() === l.toLowerCase())) return;
    setMsg("");
    const { error } = await supabase.from("listing_options").insert({ listing_id: listingId, category: cat, label: l, extra_hourly: 0 });
    if (error) setMsg(error.message.startsWith("senior_license:") ? error.message.slice(15).trim() : "Could not add that. Please try again.");
    load();
  }
  async function setExtra(id: string, v: string) {
    const n = Math.max(0, Math.min(200, Number(v) || 0));
    await supabase.from("listing_options").update({ extra_hourly: n }).eq("id", id);
    setMsg("Saved.");
    load();
  }
  async function remove(id: string) {
    await supabase.from("listing_options").delete().eq("id", id);
    load();
  }
  return (
    <div className="mt-4 rounded-2xl border border-[#D9DFCB] p-4">
      <p className="font-semibold">What you offer, with a separate price for each</p>
      <p className="mb-2 mt-0.5 text-sm text-[#5B6B5F]">Tap to add. The amount is an extra charge per hour on top of your hourly rate ($0 means no extra charge). Customers pick from these when they book. Changes save right away.</p>
      {cats.map((cat) => {
        const mine = rows.filter((r) => r.category === cat);
        const left = presetsFor(cat, service).filter((p) => !mine.some((m) => m.label === p));
        return (
          <div key={cat} className="mt-3">
            <p className="text-sm font-bold">{CATEGORY_TITLE[cat]}</p>
            {mine.length > 0 && (
              <ul className="mt-2 grid gap-2">
                {mine.map((r) => (
                  <li key={r.id + r.extra_hourly} className="flex flex-wrap items-center gap-2 rounded-xl bg-[#F3F7F3] px-3 py-2">
                    <span className="flex-1 font-semibold">{r.label}</span>
                    <span className="flex items-center gap-1 text-sm">+$<input className="w-16 rounded-lg border border-[#C9D6CC] bg-white px-2 py-1" inputMode="decimal" defaultValue={r.extra_hourly} onBlur={(e) => setExtra(r.id, e.target.value)} />/hr</span>
                    <button type="button" onClick={() => remove(r.id)} aria-label={`Remove ${r.label}`} className="text-sm font-semibold text-red-700">Remove</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              {left.map((p) => <button key={p} type="button" onClick={() => add(cat, p)} className="rounded-full border border-[#C9D6CC] px-3 py-1 text-sm font-semibold">+ {p}</button>)}
            </div>
            <div className="mt-2 flex gap-2">
              <input className="w-48 rounded-lg border border-[#C9D6CC] bg-white px-3 py-1.5 text-sm" placeholder="Add your own" maxLength={60} value={custom[cat] ?? ""} onChange={(e) => setCustom((c) => ({ ...c, [cat]: e.target.value }))} />
              <button type="button" onClick={() => { add(cat, custom[cat] ?? ""); setCustom((c) => ({ ...c, [cat]: "" })); }} className="rounded-lg border border-[#107C65] px-3 py-1.5 text-sm font-semibold text-[#107C65]">Add</button>
            </div>
          </div>
        );
      })}
      {msg && <p role="status" className="mt-2 text-sm font-semibold text-[#107C65]">{msg}</p>}
    </div>
  );
}
