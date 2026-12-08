"use client";

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export type Range = { start: string; end: string };
export type Day = { on: boolean; ranges: Range[] };
export const emptyWeek = (): Day[] => DAYS.map(() => ({ on: false, ranges: [{ start: "09:00", end: "17:00" }] }));

// Turn availability rows from the database into a week.
export function weekFromRows(rows: { weekday: number; start_time: string; end_time: string }[]): Day[] {
  const w = emptyWeek();
  rows.forEach((a) => {
    const rg = { start: a.start_time.slice(0, 5), end: a.end_time.slice(0, 5) };
    w[a.weekday] = w[a.weekday].on ? { on: true, ranges: [...w[a.weekday].ranges, rg] } : { on: true, ranges: [rg] };
  });
  return w;
}

// Returns an error message, or "" when the week is fine.
export function checkWeek(w: Day[]): string {
  for (let i = 0; i < 7; i++) {
    const d = w[i];
    if (!d.on) continue;
    const rs = [...d.ranges].sort((a, b) => a.start.localeCompare(b.start));
    for (let j = 0; j < rs.length; j++) {
      if (!rs[j].start || !rs[j].end || rs[j].end <= rs[j].start) return `${DAYS[i]}: each end time must be after its start time.`;
      if (j > 0 && rs[j].start < rs[j - 1].end) return `${DAYS[i]}: the time frames overlap.`;
    }
  }
  return "";
}

export const weekRows = (w: Day[], providerId: string, listingId: string | null) =>
  w.flatMap((d, i) => (d.on ? d.ranges.map((rg) => ({ provider_id: providerId, weekday: i, start_time: rg.start, end_time: rg.end, listing_id: listingId })) : []));

export default function AvailabilityEditor({ week, onChange }: { week: Day[]; onChange: (w: Day[]) => void }) {
  return (
    <div className="grid gap-2">
      {week.map((d, i) => {
        const set = (patch: Partial<Day>) => onChange(week.map((x, j) => (j === i ? { ...x, ...patch } : x)));
        return (
          <div key={DAYS[i]} className="flex flex-wrap items-start gap-3">
            <label className="flex w-32 items-center gap-2 py-1 font-semibold">
              <input type="checkbox" checked={d.on} onChange={(e) => set({ on: e.target.checked })} />
              {DAYS[i]}
            </label>
            {d.on ? (
              <div className="grid gap-2">
                {d.ranges.map((rg, j) => {
                  const setR = (patch: Partial<Range>) => set({ ranges: d.ranges.map((x, k) => (k === j ? { ...x, ...patch } : x)) });
                  return (
                    <div key={j} className="flex flex-wrap items-center gap-2">
                      <input type="time" value={rg.start} onChange={(e) => setR({ start: e.target.value })} className="rounded-lg border border-[#D9DFCB] px-2 py-1" aria-label={`${DAYS[i]} start`} />
                      <span>to</span>
                      <input type="time" value={rg.end} onChange={(e) => setR({ end: e.target.value })} className="rounded-lg border border-[#D9DFCB] px-2 py-1" aria-label={`${DAYS[i]} end`} />
                      {d.ranges.length > 1 && <button type="button" onClick={() => set({ ranges: d.ranges.filter((_, k) => k !== j) })} aria-label="Remove this time frame" className="rounded-full px-2 text-lg font-bold text-[#B4421A]">×</button>}
                    </div>
                  );
                })}
                <button type="button" onClick={() => {
                  const last = d.ranges[d.ranges.length - 1];
                  const h = Math.min(Number(last.end.slice(0, 2)) + 1, 22);
                  set({ ranges: [...d.ranges, { start: `${String(h).padStart(2, "0")}:00`, end: `${String(Math.min(h + 2, 23)).padStart(2, "0")}:00` }] });
                }} className="w-fit text-sm font-semibold text-[#107C65] underline">+ Add another time frame</button>
              </div>
            ) : (
              <span className="text-sm text-[#5B6B5F]">Not available</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
