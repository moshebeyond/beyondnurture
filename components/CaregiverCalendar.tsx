"use client";

import { useMemo, useState } from "react";

type Item = { id: string; starts_at: string; hours: number; status: string; who: string; sub?: string | null };
const TZ = "America/New_York";
const key = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ }); // YYYY-MM-DD in New York
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });

// Month calendar of a caregiver's (or agency's) jobs. Confirmed jobs are green, requests waiting for an answer are amber.
export default function CaregiverCalendar({ items, seeker = false }: { items: Item[]; seeker?: boolean }) {
  const today = new Date();
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [sel, setSel] = useState<string>(key(today));
  const shown = useMemo(() => items.filter((b) => ["requested", "confirmed", "completed"].includes(b.status) && !(b.status === "requested" && new Date(b.starts_at).getTime() <= Date.now())), [items]);
  const byDay = useMemo(() => {
    const m: Record<string, Item[]> = {};
    for (const b of shown) (m[key(new Date(b.starts_at))] ||= []).push(b);
    for (const k of Object.keys(m)) m[k].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    return m;
  }, [shown]);

  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const startOffset = first.getDay();
  const days = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(startOffset).fill(null), ...Array.from({ length: days }, (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), i + 1))];
  while (cells.length % 7) cells.push(null);
  const tone = (st: string) => (st === "confirmed" ? "bg-[#DDF1E6] text-[#0B5F4D]" : st === "requested" ? "bg-[#FCEBCB] text-[#8A5A00]" : "bg-[#EEF0E6] text-[#5B6B5F]");
  const todayKey = key(today);
  const selItems = byDay[sel] ?? [];
  const monthCount = Object.entries(byDay).filter(([k]) => k.startsWith(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`)).reduce((t, [, v]) => t + v.length, 0);

  return (
    <div className="rounded-2xl border border-[#D9DFCB] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label="Previous month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} className="rounded-full border border-[#C9D6CC] px-3 py-1 text-lg font-semibold">‹</button>
        <div className="text-center">
          <h3 className="text-lg font-bold text-[#26332B]">{cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h3>
          <p className="text-xs text-[#5B6B5F]">{monthCount} {seeker ? "booking" : "job"}{monthCount === 1 ? "" : "s"} this month</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => { setCursor(new Date(today.getFullYear(), today.getMonth(), 1)); setSel(todayKey); }} className="rounded-full border border-[#C9D6CC] px-3 py-1 text-sm font-semibold">Today</button>
          <button type="button" aria-label="Next month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} className="rounded-full border border-[#C9D6CC] px-3 py-1 text-lg font-semibold">›</button>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[#5B6B5F]">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d}>{d}</div>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <div key={i} className="min-h-[3.5rem] rounded-lg bg-[#FAFBF7] sm:min-h-[5.5rem]" />;
          const k = key(d);
          const list = byDay[k] ?? [];
          const on = k === sel;
          return (
            <button key={i} type="button" onClick={() => setSel(k)} className={`min-h-[3.5rem] rounded-lg border p-1 text-left align-top sm:min-h-[5.5rem] ${on ? "border-[#107C65] bg-[#F3F8F4]" : "border-[#EEF0E6] bg-white"}`}>
              <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-sm ${k === todayKey ? "bg-[#107C65] font-bold text-white" : "text-[#26332B]"}`}>{d.getDate()}</span>
              <span className="hidden sm:block">
                {list.slice(0, 2).map((b) => <span key={b.id} className={`mt-0.5 block truncate rounded px-1 text-[11px] font-semibold ${tone(b.status)}`}>{time(b.starts_at)} {b.who}</span>)}
                {list.length > 2 && <span className="mt-0.5 block text-[11px] font-semibold text-[#5B6B5F]">+{list.length - 2} more</span>}
              </span>
              {list.length > 0 && <span className="mt-1 flex gap-0.5 sm:hidden">{list.slice(0, 3).map((b) => <span key={b.id} className={`h-1.5 w-1.5 rounded-full ${b.status === "confirmed" ? "bg-[#107C65]" : b.status === "requested" ? "bg-[#E0A21A]" : "bg-[#9AA79D]"}`} />)}</span>}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-[#5B6B5F]">
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-[#107C65]" /> Confirmed</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-[#E0A21A]" /> {seeker ? "Waiting for caregiver" : "Waiting for your answer"}</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-[#9AA79D]" /> Done</span>
      </div>
      <div className="mt-4 border-t border-[#EEF0E6] pt-3">
        <p className="font-bold text-[#26332B]">{new Date(`${sel}T12:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
        {selItems.length === 0 ? <p className="mt-1 text-sm text-[#5B6B5F]">Nothing scheduled.</p> : selItems.map((b) => {
          const end = new Date(new Date(b.starts_at).getTime() + b.hours * 3600_000).toISOString();
          return (
            <div key={b.id} className={`mt-2 rounded-xl px-3 py-2 ${tone(b.status)}`}>
              <p className="font-semibold">{time(b.starts_at)} to {time(end)} · {b.who}</p>
              <p className="text-sm">{b.status === "requested" ? (seeker ? "Waiting for caregiver" : "Waiting for your answer") : b.status === "confirmed" ? "Confirmed" : "Completed"}{b.sub ? ` · ${b.sub}` : ""}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
