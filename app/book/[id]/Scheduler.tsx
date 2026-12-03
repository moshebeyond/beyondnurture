"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Avail = { weekday: number; start_time: string; end_time: string };
const TZ = "America/New_York";
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MIN_MIN = 30; // shortest job, in minutes
const MAX_MIN = 12 * 60;
const LEAD_MS = 60 * 60 * 1000; // earliest start: one hour from now

const fmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" });
function nyParts(ms: number) {
  const o: Record<string, number> = {};
  for (const p of fmt.formatToParts(new Date(ms))) if (p.type !== "literal") o[p.type] = Number(p.value);
  return { y: o.year, m: o.month, d: o.day, min: o.hour * 60 + o.minute };
}
// Caregiver hours are New York time, so every slot is built in New York time.
function nyToMs(y: number, m: number, d: number, min: number) {
  for (const off of [300, 240]) {
    const ms = Date.UTC(y, m - 1, d, 0, min) + off * 60000;
    const p = nyParts(ms);
    if (p.y === y && p.m === m && p.d === d && p.min === min) return ms;
  }
  return Date.UTC(y, m - 1, d, 0, min) + 300 * 60000;
}
function t12(min: number) {
  const h = Math.floor(min / 60), m = min % 60;
  return `${h % 12 || 12}:${m < 10 ? "0" : ""}${m} ${h >= 12 ? "pm" : "am"}`;
}
const lenText = (h: number) => (h === 1 ? "1 hour" : h < 1 ? `${h * 60} min` : `${Math.round(h * 100) / 100} hours`);
const dow = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();

export default function Scheduler({
  providerId,
  avail,
  onChange,
}: {
  providerId: string;
  avail: Avail[];
  onChange: (startIso: string | null, hours: number) => void;
}) {
  const today = useMemo(() => nyParts(Date.now()), []);
  const [view, setView] = useState({ y: today.y, m: today.m });
  const [day, setDay] = useState<{ y: number; m: number; d: number } | null>(null);
  const [startMin, setStartMin] = useState<number | null>(null);
  const [endMin, setEndMin] = useState<number | null>(null);
  const [busy, setBusy] = useState<[number, number][]>([]);

  useEffect(() => {
    (async () => {
      const from = new Date();
      const to = new Date(Date.now() + 100 * 86400000);
      const { data } = await supabase.rpc("provider_busy", { p_provider: providerId, p_from: from.toISOString(), p_to: to.toISOString() });
      setBusy(((data ?? []) as { starts_at: string; ends_at: string }[]).map((r) => [Date.parse(r.starts_at), Date.parse(r.ends_at)]));
    })();
  }, [providerId]);

  // Open windows for a weekday, in minutes. No hours set = open 8am to 8pm every day.
  function windows(w: number): [number, number][] {
    if (avail.length === 0) return [[8 * 60, 20 * 60]];
    return avail
      .filter((a) => a.weekday === w)
      .map((a) => [Number(a.start_time.slice(0, 2)) * 60 + Number(a.start_time.slice(3, 5)), Number(a.end_time.slice(0, 2)) * 60 + Number(a.end_time.slice(3, 5))] as [number, number]);
  }

  const clash = (d: { y: number; m: number; d: number }, from: number, to: number) => {
    const a = nyToMs(d.y, d.m, d.d, from), b = nyToMs(d.y, d.m, d.d, to);
    return busy.some(([bs, be]) => a < be && b > bs);
  };

  // "From" choices: any 15-minute start with at least a short job free after it.
  function startSlots(d: { y: number; m: number; d: number }) {
    const out: number[] = [];
    for (const [ws, we] of windows(dow(d.y, d.m, d.d))) {
      for (let t = ws; t + MIN_MIN <= we; t += 15) {
        if (nyToMs(d.y, d.m, d.d, t) < Date.now() + LEAD_MS) continue;
        if (clash(d, t, t + MIN_MIN)) continue;
        out.push(t);
      }
    }
    return out;
  }
  // "To" choices: every 15 minutes after the start, up to closing time or the next booking.
  function endSlots(d: { y: number; m: number; d: number }, from: number) {
    const win = windows(dow(d.y, d.m, d.d)).find(([ws, we]) => from >= ws && from < we);
    const out: number[] = [];
    if (!win) return out;
    for (let t = from + MIN_MIN; t <= win[1] && t - from <= MAX_MIN; t += 15) {
      if (clash(d, from, t)) break;
      out.push(t);
    }
    return out;
  }

  const slots = day ? startSlots(day) : [];
  const ends = day && startMin !== null ? endSlots(day, startMin) : [];
  const hours = startMin !== null && endMin !== null ? (endMin - startMin) / 60 : 0;

  useEffect(() => {
    if (!day || startMin === null || endMin === null) return onChange(null, 0);
    if (!slots.includes(startMin) || !ends.includes(endMin)) {
      setEndMin(null);
      return onChange(null, 0);
    }
    onChange(new Date(nyToMs(day.y, day.m, day.d, startMin)).toISOString(), (endMin - startMin) / 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, startMin, endMin, busy]);

  const first = dow(view.y, view.m, 1);
  const count = new Date(Date.UTC(view.y, view.m, 0)).getUTCDate();
  const lastView = (() => {
    const t = new Date(Date.UTC(today.y, today.m - 1 + 2, 1));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 };
  })();
  const canPrev = view.y > today.y || view.m > today.m;
  const canNext = view.y < lastView.y || view.m < lastView.m;
  const step = (n: number) => {
    const t = new Date(Date.UTC(view.y, view.m - 1 + n, 1));
    setView({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 });
  };

  const chip = (sel: boolean) =>
    `rounded-full border px-3.5 py-1.5 text-[14px] ${sel ? "border-[#107C65] bg-[#107C65] text-white" : "border-[#D9DFCB] bg-white text-[#26332B] hover:border-[#107C65]"}`;
  const groups = (list: number[]): [string, number[]][] =>
    ([
      ["Morning", list.filter((t) => t < 12 * 60)],
      ["Afternoon", list.filter((t) => t >= 12 * 60 && t < 17 * 60)],
      ["Evening", list.filter((t) => t >= 17 * 60)],
    ] as [string, number[]][]).filter(([, g]) => g.length);

  return (
    <div className="grid gap-5">
      <div>
        <div className="mb-2 flex items-center justify-between">
          <button type="button" aria-label="Previous month" disabled={!canPrev} onClick={() => step(-1)} className="h-9 w-9 rounded-full border border-[#D9DFCB] bg-white disabled:opacity-30">‹</button>
          <span className="font-semibold">{MONTHS[view.m - 1]} {view.y}</span>
          <button type="button" aria-label="Next month" disabled={!canNext} onClick={() => step(1)} className="h-9 w-9 rounded-full border border-[#D9DFCB] bg-white disabled:opacity-30">›</button>
        </div>
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {DAYS.map((d) => <div key={d} className="text-xs text-[#5B6B5F]">{d}</div>)}
          {Array.from({ length: first }).map((_, i) => <div key={`b${i}`} />)}
          {Array.from({ length: count }).map((_, i) => {
            const d = i + 1;
            const isPast = view.y === today.y && view.m === today.m && d < today.d;
            const open = !isPast && windows(dow(view.y, view.m, d)).length > 0;
            const sel = !!day && day.y === view.y && day.m === view.m && day.d === d;
            return (
              <button
                key={d}
                type="button"
                disabled={!open}
                aria-pressed={sel}
                onClick={() => { setDay({ y: view.y, m: view.m, d }); setStartMin(null); setEndMin(null); }}
                className={`h-10 rounded-lg border text-[15px] ${sel ? "border-[#107C65] bg-[#107C65] text-white" : open ? "border-[#107C65] bg-white font-semibold text-[#107C65] hover:bg-[#E3F1EA]" : "border-transparent bg-[#EFEDE6] text-[#9AA59C]"}`}
              >
                {d}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-[#5B6B5F]">Outlined days are open. Greyed days are closed or in the past.</p>
      </div>

      {day && (
        <div>
          <p className="mb-2 font-semibold">From</p>
          {slots.length === 0 ? (
            <p className="rounded-xl bg-white px-4 py-3 text-sm text-[#5B6B5F]">No openings that day. Try another day.</p>
          ) : (
            groups(slots).map(([name, g]) => (
              <div key={name} className="mb-3">
                <p className="mb-1.5 text-xs uppercase tracking-wide text-[#5B6B5F]">{name}</p>
                <div className="grid grid-cols-4 gap-2">
                  {g.map((t) => (
                    <button key={t} type="button" onClick={() => { setStartMin(t); setEndMin(null); }} aria-pressed={startMin === t} className={`${chip(startMin === t)} px-1`}>
                      {t12(t).replace(" ", "\u00A0")}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {day && startMin !== null && (
        <div>
          <p className="mb-2 font-semibold">Until</p>
          {ends.length === 0 ? (
            <p className="rounded-xl bg-white px-4 py-3 text-sm text-[#5B6B5F]">Not enough free time after that start. Pick an earlier start.</p>
          ) : (
            groups(ends).map(([name, g]) => (
              <div key={name} className="mb-3">
                <p className="mb-1.5 text-xs uppercase tracking-wide text-[#5B6B5F]">{name}</p>
                <div className="grid grid-cols-4 gap-2">
                  {g.map((t) => (
                    <button key={t} type="button" onClick={() => setEndMin(t)} aria-pressed={endMin === t} className={`${chip(endMin === t)} px-1`}>
                      {t12(t).replace(" ", "\u00A0")}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <p className="rounded-xl bg-white px-4 py-3 text-[15px]" aria-live="polite">
        {day && startMin !== null && endMin !== null
          ? `${DAYS[dow(day.y, day.m, day.d)]}, ${MONTHS[day.m - 1].slice(0, 3)} ${day.d} · from ${t12(startMin)} to ${t12(endMin)} (${lenText(hours)})`
          : !day ? "Choose a day to see open times." : startMin === null ? "Choose when you need them from." : "Now choose when it ends."}
      </p>
    </div>
  );
}
