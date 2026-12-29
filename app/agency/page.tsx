"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteNav from "../SiteNav";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";

type Data = {
  agency: { name: string; fee_pct: number | null; payoutsEnabled: boolean; status: string } | null;
  caregivers: { id: string; name: string; phone: string | null; active: boolean }[];
  stats: { jobs: number; gross: number; fees: number; net: number };
};
const usd = (c: number) => `$${(c / 100).toFixed(2)}`;

export default function Agency() {
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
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

  async function add() {
    setBusy(true); setError("");
    const r = await callApi("/api/agency/caregivers", { action: "add", name, phone });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Something went wrong.");
    setName(""); setPhone("");
    void load();
  }
  async function remove(id: string) {
    if (!confirm("Remove this caregiver from your roster? Their past bookings stay as they are.")) return;
    await callApi("/api/agency/caregivers", { action: "remove", id });
    void load();
  }

  if (loading) return <><SiteNav /><main className="mx-auto max-w-2xl px-5 py-10 text-[#5B6B5F]">Loading…</main></>;
  if (!d?.agency) return <><SiteNav /><main className="mx-auto max-w-2xl px-5 py-10"><p className="text-[#26332B]">This page is for invited agencies. If you received an invite link from Nurtche, please open it.</p></main></>;
  const a = d.agency;
  const people = d.caregivers.filter((c) => c.active);
  const card = "rounded-2xl border border-[#D9DFCB] bg-white p-5";
  const btn = "rounded-lg bg-[#107C65] px-4 py-2 text-sm font-semibold text-white";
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
            <p className="text-[#26332B]">Set up your agency&apos;s payouts. All earnings are sent here.</p>
            <button onClick={() => router.push("/payouts/setup")} className={`mt-3 ${btn}`}>Set up payouts</button>
          </div>
        )}
        <div className={card}>
          <h2 className="font-semibold text-[#26332B]">Run your agency</h2>
          <p className="mt-1 text-sm text-[#5B6B5F]">Families see your listings as &ldquo;Agency verified&rdquo; without your name. Requests, messages and support all come to you.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/dashboard?view=caregiver&tab=listings" className={btn}>My listings</Link>
            <Link href="/dashboard?view=caregiver&tab=requests" className={btn}>Requests</Link>
            <Link href="/messages?as=caregiver" className={btn}>Care team messages</Link>
          </div>
        </div>
        <div className={card}>
          <h2 className="font-semibold text-[#26332B]">Earnings</h2>
          <p className="mt-1 text-sm text-[#5B6B5F]">{d.stats.jobs} completed jobs · Nurtche fee {a.fee_pct ?? 20}%</p>
          <p className="mt-2 text-2xl font-semibold text-[#107C65]">{usd(d.stats.net)} <span className="text-sm font-normal text-[#5B6B5F]">after fees ({usd(d.stats.gross)} total)</span></p>
        </div>
        <div className={card}>
          <h2 className="font-semibold text-[#26332B]">Your caregivers ({people.length})</h2>
          <p className="mt-1 text-sm text-[#5B6B5F]">A private list for you. When you confirm a request you choose who is going. Families don&apos;t see these names.</p>
          {people.length === 0 && <p className="mt-2 text-sm text-[#8A5A00]">Add at least one caregiver before you can confirm requests.</p>}
          {people.map((c) => (
            <div key={c.id} className="flex items-center justify-between border-t border-[#EEF0E6] py-2 text-sm first:mt-2">
              <span>{c.name}{c.phone ? ` · ${c.phone}` : ""}</span>
              <button onClick={() => remove(c.id)} className="text-[#B4421A] underline">Remove</button>
            </div>
          ))}
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Caregiver name" className="rounded-xl border border-[#D9DFCB] px-4 py-2" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (optional)" className="rounded-xl border border-[#D9DFCB] px-4 py-2" />
            <button disabled={busy} onClick={add} className={`${btn} disabled:opacity-60`}>Add</button>
          </div>
          {error && <p className="mt-2 text-sm font-semibold text-[#B4421A]">{error}</p>}
        </div>
      </main>
    </>
  );
}
