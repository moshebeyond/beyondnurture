"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Row = { id: string; listing_id: string | null; day: string; start_time: string | null; end_time: string | null };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dayText = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${MONTHS[m - 1]} ${d}`;
};
const t12 = (t: string) => {
  const h = Number(t.slice(0, 2)), m = t.slice(3, 5);
  return `${h % 12 || 12}:${m} ${h >= 12 ? "pm" : "am"}`;
};
const when = (r: Row) => `${dayText(r.day)} · ${r.start_time && r.end_time ? `${t12(r.start_time)} to ${t12(r.end_time)}` : "All day"}`;

// Days or hours a caregiver is NOT available. listingId null = all services; otherwise just that listing.
export default function TimeOffEditor({ providerId, listingId }: { providerId: string; listingId: string | null }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [today, setToday] = useState("");
  const [day, setDay] = useState("");
  const [allDay, setAllDay] = useState(true);
  const [from, setFrom] = useState("09:00");
  const [to, setTo] = useState("12:00");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (t: string) => {
    const { data } = await supabase.from("provider_time_off").select("id, listing_id, day, start_time, end_time").eq("provider_id", providerId).gte("day", t).order("day").order("start_time", { nullsFirst: true });
    setRows((data ?? []) as Row[]);
  }, [providerId]);
  useEffect(() => {
    const n = new Date();
    const t = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
    setToday(t);
    load(t);
  }, [load]);

  async function add() {
    setErr("");
    if (!day) return setErr("Choose a date.");
    if (day < today) return setErr("Choose a date that is today or later.");
    if (!allDay && (!from || !to || to <= from)) return setErr("The end time must be after the start time.");
    setBusy(true);
    const { error } = await supabase.from("provider_time_off").insert({ provider_id: providerId, listing_id: listingId, day, start_time: allDay ? null : from, end_time: allDay ? null : to });
    setBusy(false);
    if (error) return setErr("Could not save. Please try again.");
    setDay("");
    load(today);
  }
  async function remove(id: string) {
    await supabase.from("provider_time_off").delete().eq("id", id);
    load(today);
  }

  const mine = rows.filter((r) => r.listing_id === listingId);
  const general = listingId ? rows.filter((r) => r.listing_id === null) : [];
  const inp = "rounded-lg border border-[#C9D6CC] bg-white px-3 py-2";

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-semibold">Date
          <input type="date" min={today} value={day} onChange={(e) => setDay(e.target.value)} className={inp} />
        </label>
        <label className="flex items-center gap-2 pb-2 text-[15px]"><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />All day</label>
        {!allDay && (
          <>
            <label className="grid gap-1 text-sm font-semibold">From<input type="time" value={from} onChange={(e) => setFrom(e.target.value)} className={inp} /></label>
            <label className="grid gap-1 text-sm font-semibold">To<input type="time" value={to} onChange={(e) => setTo(e.target.value)} className={inp} /></label>
          </>
        )}
        <button type="button" disabled={busy} onClick={add} className="rounded-lg border border-[#107C65] px-4 py-2 text-sm font-semibold text-[#107C65] disabled:opacity-60">Block this time</button>
      </div>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {mine.length > 0 ? (
        <ul className="grid gap-1.5">
          {mine.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg bg-[#F3F7F3] px-3 py-2 text-[15px]">
              <span>{when(r)}</span>
              <button type="button" onClick={() => remove(r.id)} className="text-sm font-semibold text-red-700 underline">Remove</button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[#5B6B5F]">{listingId ? "No extra days blocked for this service." : "No days off yet."}</p>
      )}
      {general.length > 0 && (
        <p className="text-sm text-[#5B6B5F]">Also blocked for all your services: {general.slice(0, 4).map(when).join("; ")}{general.length > 4 ? ` and ${general.length - 4} more` : ""}.</p>
      )}
    </div>
  );
}
