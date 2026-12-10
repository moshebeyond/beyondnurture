"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CaregiverShell from "@/components/CaregiverShell";
import { supabase } from "@/lib/supabase";
import { loginHref } from "@/lib/redirect";
import { STAGES, net, stageOf, usd, type MoneyJob, type MoneyStage } from "@/lib/money";

type Row = MoneyJob & { stage: MoneyStage };

export default function Money() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState<"all" | MoneyStage>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("stage");
    if (q && STAGES.some((s) => s.key === q)) setFilter(q as MoneyStage);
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
    })();
  }, [router]);

  const shown = rows.filter((r) => filter === "all" || r.stage === filter);
  const gross = shown.reduce((t, r) => t + (r.amount_cents ?? 0), 0);
  const fees = shown.reduce((t, r) => t + (r.fee_cents ?? 0), 0);
  const keep = shown.reduce((t, r) => t + net(r), 0);
  const stage = (k: MoneyStage) => STAGES.find((s) => s.key === k)!;
  const chip = (on: boolean) => `whitespace-nowrap rounded-full border px-4 py-1.5 text-sm font-semibold ${on ? "border-[#0B4F40] bg-[#0B4F40] text-white" : "border-[#BFD3C7] bg-white hover:bg-[#EEF3EE]"}`;

  return (
    <CaregiverShell active="overview">
      <div className="max-w-3xl">
        <Link href="/dashboard?view=caregiver" className="text-sm font-semibold text-[#107C65] underline">Back to overview</Link>
        <h1 className="mt-2 font-display text-4xl sm:text-5xl">Transactions</h1>
        <p className="mt-1 text-[#5B6B5F]">Money in, money out and what you keep, job by job.</p>

        <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
          <button onClick={() => setFilter("all")} className={chip(filter === "all")}>All</button>
          {STAGES.map((s) => <button key={s.key} onClick={() => setFilter(s.key)} className={chip(filter === s.key)}>{s.title}</button>)}
        </div>
        {filter !== "all" && <p className="mt-3 text-sm text-[#5B6B5F]">{stage(filter).note}</p>}

        <div className="mt-5 grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#BFD3C7] bg-white px-4 py-3"><div className="text-sm text-[#5B6B5F]">Money in</div><div className="font-display text-2xl text-[#0B4F40]">+{usd(gross)}</div></div>
          <div className="rounded-2xl border border-[#BFD3C7] bg-white px-4 py-3"><div className="text-sm text-[#5B6B5F]">Service fees out</div><div className="font-display text-2xl text-[#B4421A]">-{usd(fees)}</div></div>
          <div className="rounded-2xl border border-[#BFD3C7] bg-white px-4 py-3"><div className="text-sm text-[#5B6B5F]">You keep</div><div className="font-display text-2xl">{usd(keep)}</div></div>
        </div>

        {loading && <p className="mt-6 text-[#5B6B5F]">Loading...</p>}
        {error && <p role="alert" className="mt-6 text-red-700">{error}</p>}
        {!loading && !error && shown.length === 0 && <p className="mt-6 rounded-2xl border border-dashed border-[#BFD3C7] p-6 text-[#5B6B5F]">No transactions here yet.</p>}
        {shown.length > 0 && (
          <ul className="mt-5 divide-y divide-[#DCE6DE] overflow-hidden rounded-2xl border border-[#BFD3C7] bg-white">
            {shown.map((r) => {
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
