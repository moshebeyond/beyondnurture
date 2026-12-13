"use client";

import { useCallback, useEffect, useState } from "react";
import { callApi } from "@/lib/api";

type R = {
  tiers: { hours: number; pct: number }[]; boost: number; min: number;
  month: { start: string; hours: number; boosted: number; pct: number; estimate: number; next: { hours: number; pct: number } | null };
  balance: number; earned: number; history: { month: string; raw_hours: number; pct: number; reward_cents: number }[];
};
const usd = (c: number) => `$${(c / 100).toFixed(2)}`;

export function RewardsCard() {
  const [r, setR] = useState<R | null>(null);
  const [info, setInfo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => { const x = await callApi<R>("/api/rewards"); if (x.ok) setR(x.data as R); }, []);
  useEffect(() => { load(); }, [load]);
  if (!r) return null;

  const top = r.tiers[r.tiers.length - 1].hours;
  const pctBar = Math.min(100, (r.month.boosted / top) * 100);
  const name = new Date(r.month.start).toLocaleString([], { month: "long", timeZone: "UTC" });
  async function cash() {
    setBusy(true); setMsg("");
    const x = await callApi("/api/rewards/cashout");
    setBusy(false);
    setMsg(x.ok ? "Sent to your payout account." : x.data.error ?? "Something went wrong.");
    load();
  }
  return (
    <div className="mt-6 rounded-2xl border border-[#BFD3C7] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="font-display text-2xl">Rewards</h2><p className="text-sm text-[#5B6B5F]">Work more hours on Beyond Nurture, earn cashback on every job that month.</p></div>
        <button onClick={() => setInfo(!info)} className="text-sm font-bold text-[#107C65] underline">How it works</button>
      </div>
      {info && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[#5B6B5F]">
          {r.tiers.map((t) => <li key={t.hours}>{t.hours}+ hours in a month: {t.pct}% cashback on all that month&apos;s bookings</li>)}
          <li>Hours for a returning client count {r.boost}x toward your tier.</li>
          <li>Only finished, paid jobs booked through the app count. Refunded or reported jobs do not.</li>
          <li>Your cashback is added on the 5th of the next month. Cash out any time once you have {usd(r.min)}.</li>
        </ul>
      )}
      <div className="mt-4">
        <div className="flex items-baseline justify-between text-sm"><span className="font-semibold">{name}: {r.month.hours.toFixed(1)} hrs{r.month.boosted > r.month.hours ? ` (counts as ${r.month.boosted.toFixed(1)})` : ""}</span><span className="text-[#5B6B5F]">{r.month.pct}% cashback now</span></div>
        <div className="relative mt-2 h-3 rounded-full bg-[#E3F1EA]">
          <div className="h-3 rounded-full bg-[#107C65]" style={{ width: `${pctBar}%` }} />
          {r.tiers.map((t) => <span key={t.hours} className="absolute top-0 h-3 w-0.5 bg-white" style={{ left: `${(t.hours / top) * 100}%` }} />)}
        </div>
        <p className="mt-2 text-sm text-[#5B6B5F]">{r.month.next ? `${(r.month.next.hours - r.month.boosted).toFixed(1)} more hours to unlock ${r.month.next.pct}%.` : "You reached the top tier. Great work!"} {r.month.estimate > 0 && `Estimated cashback so far: ${usd(r.month.estimate)}.`}</p>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF0E6] pt-4">
        <div><div className="text-sm text-[#5B6B5F]">Cashback balance</div><div className="font-display text-3xl text-[#0B4F40]">{usd(r.balance)}</div></div>
        <button disabled={busy || r.balance < r.min} onClick={cash} className="h-11 rounded-full bg-[#107C65] px-6 font-bold text-white disabled:opacity-50">{busy ? "Sending..." : "Cash out"}</button>
      </div>
      {msg && <p role="status" className="mt-2 text-sm font-semibold text-[#107C65]">{msg}</p>}
    </div>
  );
}
