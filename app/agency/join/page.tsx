"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import SiteNav from "../../SiteNav";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";

const field = "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";
const STATEMENT = "I confirm that every caregiver my agency sends to a family has passed a background check done by my agency, and that my agency takes full responsibility for them and for the care they provide. If my agency provides hands-on personal care or home health aide services, it holds a current New York State Department of Health home care license (LHCSA or CHHA), and I will send a copy on request.";

function Inner() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [signer, setSigner] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return router.replace(`/signup?next=${encodeURIComponent(`/agency/join?token=${token}`)}`);
      setReady(true);
    })();
  }, [router, token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim()) return setError("Please enter your agency name.");
    setBusy(true);
    const r = await callApi("/api/agency/accept", { token, name: name.trim(), signer, attested: ok });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Something went wrong.");
    router.push("/agency");
  }

  if (!ready) return null;
  return (
    <main className="mx-auto max-w-lg px-5 py-10">
      <h1 className="font-serif text-3xl text-[#26332B]">Join Nurtche as an agency</h1>
      <p className="mt-2 text-[#5B6B5F]">You were invited. Create your agency, add your listings and your caregivers. Families book your listings, and all payouts go to your agency.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <input className={field} placeholder="Agency name" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="rounded-xl border border-[#D9DFCB] bg-[#F7F9F2] p-4 text-sm leading-relaxed text-[#26332B]">{STATEMENT}</div>
        <label className="flex items-start gap-3 text-sm text-[#26332B]"><input type="checkbox" className="mt-1" checked={ok} onChange={(e) => setOk(e.target.checked)} />I confirm and accept responsibility</label>
        <input className={field} placeholder="Type your full name to sign" value={signer} onChange={(e) => setSigner(e.target.value)} />
        {error && <p className="text-sm font-semibold text-[#B4421A]">{error}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-[#107C65] px-4 py-3 font-semibold text-white disabled:opacity-60">{busy ? "Creating…" : "Create agency account"}</button>
      </form>
    </main>
  );
}

export default function AgencyJoin() {
  return <><SiteNav /><Suspense><Inner /></Suspense></>;
}
