"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CaregiverShell from "@/components/CaregiverShell";
import { supabase } from "@/lib/supabase";
import { loginHref } from "@/lib/redirect";
import { callApi } from "@/lib/api";
import { STAGES, net, stageOf, usd, type MoneyJob, type MoneyStage } from "@/lib/money";

type Row = MoneyJob & { stage: MoneyStage };
type Payout = { id: string; amount: number; status: string; created: number; arrival: number; failure: string | null };
type Balance = { available: number; pending: number } | null;
const PAYOUT_LABEL: Record<string, string> = { paid: "Paid to your bank", in_transit: "On the way", pending: "Scheduled", canceled: "Canceled", failed: "Failed" };

export default function Money() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState<string>("all"); // "all", "payouts", or one or more stages joined by commas
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [balance, setBalance] = useState<Balance>(null);
  const [payoutsDown, setPayoutsDown] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("stage");
    if (q === "payouts") setFilter("payouts");
    else if (q && q !== "all" && q.split(",").every((k) => STAGES.some((s) => s.key === k))) setFilter(q);
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) return router.replace(loginHref());
      const { data: pp } = await supabase.from("provider_profiles").select("id").eq("id", user.id).maybeSingle();
      if (!pp) return router.replace("/");
      const { data, error: err } = await supabase
        .from("bookings")
        .select("id, starts_at, hours, status, payment_status, release_after, amount_cents, fee_cents, customer:profiles!customer_id(full_name)")
        .eq("provider_id", user.id)
        .order("starts_at", { ascending: false })
        .limit(500);
      if (err) { setError("We couldn't load your transactions."); setLoading(false); return; }
      const now = Date.now();
      const out: Row[] = [];
      ((data ?? []) as unknown as MoneyJob[]).forEach((b) => { const st = stageOf(b, now); if (st) out.push({ ...b, stage: st }); });
      setRows(out);
      setLoading(false);
      const pr = await callApi<{ payouts: Payout[]; balance: Balance; unavailable?: boolean }>("/api/stripe/payouts");
      if (pr.ok) { setPayouts(pr.data.payouts ?? []); setBalance(pr.data.balance ?? null); setPayoutsDown(!!pr.data.unavailable); }
    })();
  }, [router]);

  const picked = filter.split(",");
  const jobsShown = filter === "payouts" ? [] : rows.filter((r) => filter === "all" || picked.includes(r.stage));
  const payoutsShown = filter === "all" || filter === "payouts" ? payouts : [];
  const gross = jobsShown.reduce((t, r) => t + (r.amount_cents ?? 0), 0);
  const fees = jobsShown.reduce((t, r) => t + (r.fee_cents ?? 0), 0);
  const keep = jobsShown.reduce((t, r) => t + net(r), 0);
  const toBank = payouts.filter((p) => p.status === "paid").reduce((t, p) => t + p.amount, 0);
  const onTheWay = payouts.filter((p) => p.status === "in_transit" || p.status === "pending").reduce((t, p) => t + p.amount, 0);
  // One timeline: jobs by date, payouts by the day they were created.
  type Entry = { at: number; job?: Row; payout?: Payout };
  const entries: Entry[] = [
    ...jobsShown.map((r) => ({ at: new Date(r.starts_at).getTime(), job: r })),
    ...payoutsShown.map((p) => ({ at: p.created * 1000, payout: p })),
  ].sort((x, y) => y.at - x.at);
  const stage = (k: MoneyStage) => STAGES.find((s) => s.key === k)!;
  const pick = (f: string) => { setFilter(f); window.history.replaceState(null, "", `/dashboard/money?stage=${f}`); };
  const chip = (on: boolean) => `whitespace-nowrap rounded-full border px-4 py-1.5 text-sm font-semibold ${on ? "border-[#0B4F40] bg-[#0B4F40] text-white" : "border-[#BFD3C7] bg-white hover:bg-[#EEF3EE]"}`;

  return (
    <CaregiverShell active="overview">
      <div className="max-w-3xl">
        <Link href="/dashboard?view=caregiver" className="text-sm font-semibold text-[#107C65] underline">Back to overview</Link>
        <h1 className="mt-2 font-display text-4xl sm:text-5xl">Transactions</h1>
        <p className="mt-1 text-[#5B6B5F]">Money in, money out and what you keep, job by job.</p>

        <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
          <button onClick={() => pick("all")} className={chip(filter === "all")}>All</button>
          {STAGES.map((s) => <button key={s.key} onClick={() => pick(s.key)} className={chip(filter !== "all" && filter !== "payouts" && picked.includes(s.key))}>{s.title}</button>)}
          <button onClick={() => pick("payouts")} className={chip(filter === "payouts")}>Bank payouts</button>
        </div>
        {filter !== "all" && filter !== "payouts" && <p className="mt-3 text-sm text-[#5B6B5F]">{picked.map((k) => stage(k as MoneyStage).note).join(" ")}</p>}
        {filter === "payouts" && <p className="mt-3 text-sm text-[#5B6B5F]">Transfers from your payout account to your bank, made automatically by Stripe.</p>}

        {filter === "payouts" ? (
          <div className="mt-5 grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[#BFD3C7] bg-white px-4 py-3"><div className="text-sm text-[#5B6B5F]">Paid to your bank</div><div className="font-display text-2xl text-[#0B4F40]">{usd(toBank)}</div></div>
            <div className="rounded-2xl border border-[#BFD3C7] bg-white px-4 py-3"><div className="text-sm text-[#5B6B5F]">On the way</div><div className="font-display text-2xl">{usd(onTheWay)}</div></div>
            <div className="rounded-2xl border border-[#BFD3C7] bg-white px-4 py-3"><div className="text-sm text-[#5B6B5F]">Waiting to be paid out</div><div className="font-display text-2xl">{balance ? usd(balance.available + balance.pending) : "-"}</div></div>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#BFD3C7] bg-white px-4 py-3"><div className="text-sm text-[#5B6B5F]">Money in</div><div className="font-display text-2xl text-[#0B4F40]">+{usd(gross)}</div></div>
            <div className="rounded-2xl border border-[#BFD3C7] bg-white px-4 py-3"><div className="text-sm text-[#5B6B5F]">Service fees out</div><div className="font-display text-2xl text-[#B4421A]">-{usd(fees)}</div></div>
            <div className="rounded-2xl border border-[#BFD3C7] bg-white px-4 py-3"><div className="text-sm text-[#5B6B5F]">You keep</div><div className="font-display text-2xl">{usd(keep)}</div></div>
            <div className="rounded-2xl border border-[#BFD3C7] bg-white px-4 py-3"><div className="text-sm text-[#5B6B5F]">Paid to your bank</div><div className="font-display text-2xl">-{usd(toBank)}</div></div>
          </div>
        )}
        {payoutsDown && (filter === "all" || filter === "payouts") && <p className="mt-3 text-sm text-[#8A3A12]">We couldn&apos;t load your bank payouts right now. Please try again later.</p>}

        {loading && <p className="mt-6 text-[#5B6B5F]">Loading...</p>}
        {error && <p role="alert" className="mt-6 text-red-700">{error}</p>}
        {!loading && !error && entries.length === 0 && <p className="mt-6 rounded-2xl border border-dashed border-[#BFD3C7] p-6 text-[#5B6B5F]">No transactions here yet.</p>}
        {entries.length > 0 && (
          <ul className="mt-5 divide-y divide-[#DCE6DE] overflow-hidden rounded-2xl border border-[#BFD3C7] bg-white">
            {entries.map((e) => {
              if (e.payout) {
                const p = e.payout;
                return (
                  <li key={p.id} className="grid gap-2 bg-[#F8FAF8] px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                    <div className="min-w-0">
                      <p className="font-bold">Payout to your bank</p>
                      <p className="text-sm text-[#5B6B5F]">{new Date(p.created * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}{p.status !== "failed" && p.status !== "canceled" ? ` · arrives ${new Date(p.arrival * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}</p>
                      <p className={`mt-1 text-sm font-semibold ${p.status === "failed" ? "text-[#B4421A]" : ""}`}>{PAYOUT_LABEL[p.status] ?? p.status}{p.failure ? `: ${p.failure}` : ""}</p>
                    </div>
                    <p className="text-base font-bold sm:text-right">-{usd(p.amount)}</p>
                  </li>
                );
              }
              const r = e.job!;
              const st = stage(r.stage);
              return (
                <li key={r.id} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="font-bold">{r.customer?.full_name ?? "Customer"}</p>
                    <p className="text-sm text-[#5B6B5F]">{new Date(r.starts_at).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })} · {r.hours} hour{r.hours === 1 ? "" : "s"}</p>
                    <p className="mt-1 inline-flex items-center gap-2 text-sm font-semibold"><span className={`h-2.5 w-2.5 rounded-full ${st.dot}`} />{st.title}</p>
                  </div>
                  <div className="text-sm sm:text-right">
                    <p className="text-[#0B4F40]">In +{usd(r.amount_cents ?? 0)}</p>
                    <p className="text-[#B4421A]">Service fee -{usd(r.fee_cents ?? 0)}</p>
                    <p className="text-base font-bold">You keep {usd(net(r))}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </CaregiverShell>
  );
}
