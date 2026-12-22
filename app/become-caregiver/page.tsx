"use client";

import { hasLink } from "@/lib/links";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { callApi } from "@/lib/api";
import SiteNav from "../SiteNav";
import { supabase, SERVICES, type Service } from "@/lib/supabase";

const field = "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

const BENEFITS: [string, string][] = [
  ["You keep 80%", "A flat 20% fee. Families pay no extra service fee on top of your price."],
  ["Monthly rewards", "Work more, earn a bigger bonus: 1% at 10 hours a month, 2% at 25 and 3% at 40, on all that month's bookings. Withdraw any time."],
  ["Your own pricing, including for groups", "Set your hourly rate, how many children, pets or people it includes, and what each additional one costs."],
  ["Earn 3% on referrals, for life", "Get 3% of every booking made by a caregiver or family you refer."],
  ["Your details stay private", "Clients see your address and phone only after you accept a booking."],
  ["Paid reliably", "The family's card is charged when you accept. You are paid after the job, and automatically 36 hours later if they forget to mark it complete."],
  ["One profile, four services", "Offer senior care, babysitting, pet sitting and housekeeping from the same account."],
];

export default function BecomeCaregiver() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [started, setStarted] = useState(false);
  const [service, setService] = useState<Service>("pet");
  const [rate, setRate] = useState("25");
  const [bio, setBio] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (new URLSearchParams(window.location.search).get("start") === "1") setStarted(true);
      setSignedIn(!!user);
      if (!user) return setReady(true);
      const { data } = await supabase.from("provider_profiles").select("id").eq("id", user.id).maybeSingle();
      if (data) return router.replace("/dashboard?view=caregiver");
      setReady(true);
    })();
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!(Number(rate) >= 5)) return setError("Hourly rate must be at least $5.");
    setBusy(true);
    if (/(https?:\/\/|www\.)/i.test(bio) || hasLink(bio)) return setError("Links and web addresses aren't allowed in descriptions. Please remove them.");
    const { error: err } = await supabase.rpc("become_caregiver", { p_service: service, p_rate: Number(rate), p_bio: bio.trim() });
    setBusy(false);
    if (err) return setError("We couldn't create your listing. Please try again.");
    await callApi("/api/provider/zip", {});
    router.push("/dashboard?view=caregiver");
  }

  const go = () => (signedIn ? setStarted(true) : router.push("/signup?next=%2Fbecome-caregiver%3Fstart%3D1"));

  if (!started) {
    return (
      <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
        <SiteNav />
        <section className="mx-auto max-w-2xl px-6 py-10">
          <h1 className="text-4xl font-extrabold">Care for others. Keep more of what you earn.</h1>
          <p className="mt-2 text-[#5B6B5F]">Here is what you get as a Nurtche caregiver.</p>
          <ul className="mt-6 grid gap-3">
            {BENEFITS.map(([t, d]) => (
              <li key={t} className="rounded-2xl border border-[#D9DFCB] bg-white p-4">
                <p className="text-lg font-bold text-[#0B4F40]">{t}</p>
                <p className="mt-1 text-[#5B6B5F]">{d}</p>
              </li>
            ))}
          </ul>
          <button onClick={go} disabled={!ready} className="mt-6 w-full rounded-full bg-[#107C65] px-6 py-3 text-lg font-semibold text-white disabled:opacity-60">Continue</button>
          <p className="mt-3 text-center text-sm text-[#5B6B5F]">It is free to join. We review every new listing before it goes live.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-md px-6 py-10">
        <h1 className="text-4xl font-extrabold">Become a caregiver</h1>
        <p className="mt-2 text-[#5B6B5F]">
          Earn money giving care with the same account you use to book it. We review every new listing before it goes live.
        </p>
        {ready && (
          <form onSubmit={submit} className="mt-6 grid gap-4">
            <label className="grid gap-1 font-semibold">Service
              <select className={field} value={service} onChange={(e) => setService(e.target.value as Service)}>
                {(Object.keys(SERVICES) as Service[]).map((k) => (<option key={k} value={k}>{SERVICES[k]}</option>))}
              </select>
            </label>
            <label className="grid gap-1 font-semibold">Hourly rate ($)
              <input className={field} type="number" min={5} value={rate} onChange={(e) => setRate(e.target.value)} />
            </label>
            <label className="grid gap-1 font-semibold">About you
              <textarea className={field} rows={4} maxLength={1000} value={bio} onChange={(e) => setBio(e.target.value)} />
            </label>
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <button disabled={busy} className="rounded-full bg-[#107C65] px-6 py-3 font-semibold text-white">
              {busy ? "Creating..." : "Create my listing"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
