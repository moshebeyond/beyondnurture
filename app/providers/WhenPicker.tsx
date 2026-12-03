"use client";

import { useEffect, useRef, useState } from "react";

const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const t12 = (min: number) => `${Math.floor(min / 60) % 12 || 12}:${pad(min % 60)} ${min >= 720 ? "pm" : "am"}`;
const TIMES = Array.from({ length: 96 }, (_, i) => i * 15).filter((m) => m >= 360 && m <= 23 * 60);

// Calendar popup with a time dropdown, same look as the booking page.
export default function WhenPicker({ date, time, until, onChange }: { date: string; time: string; until: string; onChange: (date: string, time: string, until: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const label = date
    ? `${new Date(`${date}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}${time ? `, ${t12(Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)))}${until ? ` – ${t12(Number(until.slice(0, 2)) * 60 + Number(until.slice(3, 5)))}` : ""}` : ""}`
    : "Any day";

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(!open)} className="w-full rounded-xl border border-[#D9DFCB] bg-white px-3 py-2.5 text-left" aria-expanded={open}>
        {label}
      </button>
      {open && (
        <Panel date={date} time={time} until={until} onChange={onChange} close={() => setOpen(false)} />
      )}
    </div>
  );
}

function Panel({ date, time, until, onChange, close }: { date: string; time: string; until: string; onChange: (d: string, t: string, u: string) => void; close: () => void }) {
  const [now] = useState(() => new Date());
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const first = new Date(view.y, view.m, 1).getDay();
  const count = new Date(view.y, view.m + 1, 0).getDate();
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const step = (n: number) => setView((v) => { const d = new Date(v.y, v.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  return (
        <div className="absolute left-0 z-30 mt-2 w-[19rem] max-w-[90vw] rounded-2xl border border-[#D9DFCB] bg-white p-4 shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Previous month" onClick={() => step(-1)} className="rounded-full px-3 py-1 text-lg">‹</button>
            <p className="font-bold">{MONTHS[view.m]} {view.y}</p>
            <button type="button" aria-label="Next month" onClick={() => step(1)} className="rounded-full px-3 py-1 text-lg">›</button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-sm">
            {DAYS.map((d) => <span key={d} className="py-1 text-xs font-semibold text-[#5B6B5F]">{d}</span>)}
            {Array.from({ length: first }).map((_, i) => <span key={`b${i}`} />)}
            {Array.from({ length: count }, (_, i) => i + 1).map((d) => {
              const s = `${view.y}-${pad(view.m + 1)}-${pad(d)}`;
              const past = s < todayStr;
              const sel = s === date;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={past}
                  onClick={() => onChange(s, time, until)}
                  className={`aspect-square rounded-lg font-semibold ${sel ? "bg-[#107C65] text-white" : past ? "text-[#B8C0B4]" : "border border-[#107C65]/40 hover:bg-[#E3F1EA]"}`}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-sm font-semibold">From
              <select className="rounded-xl border border-[#D9DFCB] bg-white px-2 py-2.5 font-normal" value={time}
                onChange={(e) => onChange(date, e.target.value, until && e.target.value && until <= e.target.value ? "" : until)}>
                <option value="">Any</option>
                {TIMES.map((m) => <option key={m} value={hhmm(m)}>{t12(m)}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold">To
              <select className="rounded-xl border border-[#D9DFCB] bg-white px-2 py-2.5 font-normal disabled:opacity-50" value={until} disabled={!time}
                onChange={(e) => onChange(date, time, e.target.value)}>
                <option value="">{time ? "Any" : "From first"}</option>
                {TIMES.filter((m) => hhmm(m) > time).map((m) => <option key={m} value={hhmm(m)}>{t12(m)}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-3 flex justify-between">
            <button type="button" onClick={() => onChange("", "", "")} className="text-sm font-semibold underline">Clear</button>
            <button type="button" onClick={close} className="rounded-full bg-[#107C65] px-5 py-1.5 text-sm font-semibold text-white">Done</button>
          </div>
        </div>
  );
}
