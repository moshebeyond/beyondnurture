"use client";

export type BFilter = "all" | "today" | "upcoming" | "action" | "past";
export type BSort = "soon" | "late" | "new" | "amount";

type B = { status: string; starts_at: string; hours: number; amount_cents?: number | null; hourly_rate?: number | null };

export const isPast = (b: B) => ["completed", "cancelled", "expired"].includes(b.status) || (b.status === "requested" && new Date(b.starts_at).getTime() <= Date.now());
export const isLive = (b: B) => b.status === "confirmed" && new Date(b.starts_at).getTime() <= Date.now() && new Date(b.starts_at).getTime() + b.hours * 3600_000 > Date.now();

export function applyView<T extends B>(rows: T[], f: BFilter, s: BSort, needsAction: (b: T) => boolean): T[] {
  const sameDay = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
  const out = rows.filter((b) => f === "all" ? true : f === "today" ? sameDay(b.starts_at) && !isPast(b) : f === "upcoming" ? !isPast(b) : f === "action" ? needsAction(b) : isPast(b));
  const amt = (b: T) => b.amount_cents ?? Math.round(Number(b.hourly_rate ?? 0) * b.hours * 100);
  // "Soonest first" puts what is coming up first (soonest on top), then past items with the most recent first.
  const soon = (a: T, b: T) => (isPast(a) !== isPast(b) ? (isPast(a) ? 1 : -1) : isPast(a) ? b.starts_at.localeCompare(a.starts_at) : a.starts_at.localeCompare(b.starts_at));
  return [...out].sort((a, b) => s === "soon" ? soon(a, b) : s === "late" ? b.starts_at.localeCompare(a.starts_at) : s === "amount" ? amt(b) - amt(a) : 0);
}

const CHIPS: [BFilter, string][] = [["all", "All"], ["today", "Today"], ["upcoming", "Upcoming"], ["action", "Needs action"], ["past", "Past"]];

export default function BookingToolbar({ f, s, setF, setS, actionCount }: { f: BFilter; s: BSort; setF: (f: BFilter) => void; setS: (s: BSort) => void; actionCount: number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter bookings">
        {CHIPS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)} className={`rounded-full border px-4 py-2 text-sm font-semibold ${f === k ? "border-[#107C65] bg-[#107C65] text-white" : "border-[#C9D6CC] bg-white text-[#26332B]"}`}>
            {label}{k === "action" && actionCount > 0 ? ` (${actionCount})` : ""}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm text-[#5B6B5F]">Sort by
        <select value={s} onChange={(e) => setS(e.target.value as BSort)} className="rounded-lg border border-[#C9D6CC] bg-white px-3 py-2 text-[#26332B]">
          <option value="soon">Date, soonest first</option>
          <option value="late">Date, latest first</option>
          <option value="amount">Highest amount</option>
        </select>
      </label>
    </div>
  );
}
