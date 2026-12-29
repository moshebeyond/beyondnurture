"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import SiteNav from "../SiteNav";
import { supabase, SERVICES, type Service } from "@/lib/supabase";
import { callApi } from "@/lib/api";

type Data = {
  agency: { name: string; fee_pct: number | null; payoutsEnabled: boolean; status: string } | null;
  agents: { id: string; display_name: string; service: Service; status: string }[];
  invites: { token: string; email: string | null; expires_at: string }[];
  stats: { jobs: number; gross: number; fees: number; net: number };
};
const usd = (c: number) => `$${(c / 100).toFixed(2)}`;

export default function Agency() {
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [link, setLink] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return router.replace("/login?next=%2Fagency");
    const r = await callApi<Data>("/api/agency/me");
    if (r.ok) setD(r.data as Data);
    setLoading(false);
  }, [router]);
  useEffect(() => { void load(); }, [load]);

  async function invite() {
    setBusy(true); setError(""); setLink("");
    const r = await callApi<{ link?: string }>("/api/agency/invite", { email });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Something went wrong.");
    setLink(r.data.link ?? "");
    setEmail("");
    void load();
  }

  if (loading) return <><SiteNav /><main className="mx-auto max-w-2xl px-5 py-10 text-[#5B6B5F]">Loading…</main></>;
  if (!d?.agency) return <><SiteNav /><main className="mx-auto max-w-2xl px-5 py-10"><p className="text-[#26332B]">This page is for invited agencies. If you received an invite link from Nurtche, please open it.</p></main></>;
  const a = d.agency;
  const card = "rounded-2xl border border-[#D9DFCB] bg-white p-5";
  return (
    <>
      <SiteNav />
      <main className="mx-auto max-w-2xl space-y-5 px-5 py-10">
        <div className="flex items-center justify-between">
          <h1 className="font-serif text-3xl text-[#26332B]">{a.name}</h1>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${a.payoutsEnabled ? "bg-[#E1F2EC] text-[#107C65]" : "bg-[#FFF1D6] text-[#8A5A00]"}`}>{a.payoutsEnabled ? "Payouts ready" : "Payouts not set up"}</span>
        </div>
        {!a.payoutsEnabled && (
          <div className={card}>
            <p className="text-[#26332B]">Set up your agency&apos;s payouts. All your agents&apos; earnings are sent here.</p>
            <button onClick={() => router.push("/payouts/setup")} className="mt-3 rounded-lg bg-[#107C65] px-4 py-2 text-sm font-semibold text-white">Set up payouts</button>
          </div>
        )}
        <div className={card}>
          <h2 className="font-semibold text-[#26332B]">Earnings</h2>
          <p className="mt-1 text-sm text-[#5B6B5F]">{d.stats.jobs} completed jobs · Nurtche fee {a.fee_pct ?? 20}%</p>
          <p className="mt-2 text-2xl font-semibold text-[#107C65]">{usd(d.stats.net)} <span className="text-sm font-normal text-[#5B6B5F]">after fees ({usd(d.stats.gross)} total)</span></p>
        </div>
        <div className={card}>
          <h2 className="font-semibold text-[#26332B]">Your agents ({d.agents.length})</h2>
          {d.agents.length === 0 && <p className="mt-2 text-sm text-[#5B6B5F]">No agents yet. Invite your first below.</p>}
          {d.agents.map((g) => (
            <div key={g.id} className="flex justify-between border-t border-[#EEF0E6] py-2 text-sm first:mt-2"><span>{g.display_name} · {SERVICES[g.service]}</span><span className="text-[#5B6B5F] capitalize">{g.status}</span></div>
          ))}
          {d.invites.map((i) => <div key={i.token} className="flex justify-between border-t border-[#EEF0E6] py-2 text-sm"><span>{i.email || "Invite link"}</span><span className="text-[#8A5A00]">Invited</span></div>)}
        </div>
        <div className={card}>
          <h2 className="font-semibold text-[#26332B]">Invite an agent</h2>
          <p className="mt-1 text-sm text-[#5B6B5F]">Creates a one-time link, valid 14 days. Send it to your agent yourself.</p>
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Agent email (optional, for your own reference)" className="mt-3 w-full rounded-xl border border-[#D9DFCB] px-4 py-3" />
          <button disabled={busy} onClick={invite} className="mt-3 rounded-lg bg-[#107C65] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">Create invite link</button>
          {error && <p className="mt-2 text-sm font-semibold text-[#B4421A]">{error}</p>}
          {link && <div className="mt-3 break-all rounded-xl bg-[#F7F9F2] p-3 text-sm"><p className="font-semibold">Copy and send this link:</p><p className="mt-1 select-all">{link}</p></div>}
        </div>
      </main>
    </>
  );
}
