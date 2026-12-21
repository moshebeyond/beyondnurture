// Same scheduling rules as the website (app/book/[id]/Scheduler.tsx). Caregiver hours are New York time.
export type Avail = { weekday: number; start_time: string; end_time: string };
export type Day = { y: number; m: number; d: number };
export type Slot = { t: number; ok: boolean };
const TZ = "America/New_York";
const MIN_MIN = 30;
const MAX_MIN = 12 * 60;

const fmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" });
export function nyParts(ms: number) {
  const o: Record<string, number> = {};
  for (const p of fmt.formatToParts(new Date(ms))) if (p.type !== "literal") o[p.type] = Number(p.value);
  return { y: o.year, m: o.month, d: o.day, min: o.hour * 60 + o.minute };
}
export function nyToMs(y: number, m: number, d: number, min: number) {
  for (const off of [300, 240]) {
    const ms = Date.UTC(y, m - 1, d, 0, min) + off * 60000;
    const p = nyParts(ms);
    if (p.y === y && p.m === m && p.d === d && p.min === min) return ms;
  }
  return Date.UTC(y, m - 1, d, 0, min) + 300 * 60000;
}
export const t12 = (min: number) => {
  const h = Math.floor(min / 60), m = min % 60;
  return `${h % 12 || 12}:${m < 10 ? "0" : ""}${m} ${h >= 12 ? "pm" : "am"}`;
};
export const lenText = (h: number) => (h === 1 ? "1 hour" : h < 1 ? `${Math.round(h * 60)} min` : `${Math.round(h * 100) / 100} hours`);
export const dow = (d: Day) => new Date(Date.UTC(d.y, d.m - 1, d.d)).getUTCDay();
export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function nextDays(n: number): Day[] {
  const t = nyParts(Date.now());
  return Array.from({ length: n }, (_, i) => {
    const x = new Date(Date.UTC(t.y, t.m - 1, t.d + i));
    return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() };
  });
}

export function makeScheduler(avail: Avail[], busy: [number, number][], minHours: number, noticeHours: number) {
  // No hours set = open 8am to 8pm every day.
  const windows = (w: number): [number, number][] =>
    avail.length === 0
      ? [[8 * 60, 20 * 60]]
      : avail.filter((a) => a.weekday === w).map((a) => [Number(a.start_time.slice(0, 2)) * 60 + Number(a.start_time.slice(3, 5)), Number(a.end_time.slice(0, 2)) * 60 + Number(a.end_time.slice(3, 5))] as [number, number]);
  const clash = (d: Day, from: number, to: number) => {
    const a = nyToMs(d.y, d.m, d.d, from), b = nyToMs(d.y, d.m, d.d, to);
    return busy.some(([bs, be]) => a < be && b > bs);
  };
  const minMin = Math.max(MIN_MIN, Math.round(minHours * 60));
  const startAll = (d: Day): Slot[] => {
    const out: Slot[] = [];
    for (const [ws, we] of windows(dow(d))) for (let t = ws; t + minMin <= we; t += 15) out.push({ t, ok: nyToMs(d.y, d.m, d.d, t) >= Date.now() + noticeHours * 3600_000 && !clash(d, t, t + minMin) });
    return out;
  };
  const endAll = (d: Day, from: number): Slot[] => {
    const win = windows(dow(d)).find(([ws, we]) => from >= ws && from < we);
    const out: Slot[] = [];
    if (!win) return out;
    for (let t = from + minMin; t <= win[1] && t - from <= MAX_MIN; t += 15) out.push({ t, ok: !clash(d, from, t) });
    return out;
  };
  return { startAll, endAll };
}
