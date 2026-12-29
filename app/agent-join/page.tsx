"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import SiteNav from "../SiteNav";
import { supabase, SERVICES, type Service } from "@/lib/supabase";
import { callApi } from "@/lib/api";

const field = "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

function Inner() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [ready, setReady] = useState(false);
  const [service, setService] = useState<Service>("senior");
  const [rate, setRate] = useState("25");
  const [bio, setBio] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return router.replace(`/signup?next=${encodeURIComponent(`/agent-join?token=${token}`)}`);
      setReady(true);
    })();
  }, [router, token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const r = await callApi("/api/agency/join", { token, service, rate: Number(rate), bio });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Something went wrong.");
    await callApi("/api/provider/zip", {});
    router.push("/dashboard?view=caregiver");
  }

  if (!ready) return null;
  return (
    <main className="mx-auto max-w-lg px-5 py-10">
      <h1 className="font-serif text-3xl text-[#26332B]">Join your agency&apos;s team</h1>
      <p className="mt-2 text-[#5B6B5F]">Set up your profile. Your agency verifies you and receives the payments for your jobs.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <select className={field} value={service} onChange={(e) => setService(e.target.value as Service)}>
          {(Object.keys(SERVICES) as Service[]).map((k) => <option key={k} value={k}>{SERVICES[k]}</option>)}
        </select>
        <input className={field} type="number" min={5} value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Hourly rate ($)" />
        <textarea className={field} rows={4} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="A short description of you and your experience" />
        {error && <p className="text-sm font-semibold text-[#B4421A]">{error}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-[#107C65] px-4 py-3 font-semibold text-white disabled:opacity-60">{busy ? "Creating…" : "Create my profile"}</button>
      </form>
    </main>
  );
}

export default function AgentJoin() {
  return <><SiteNav /><Suspense><Inner /></Suspense></>;
}
