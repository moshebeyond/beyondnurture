"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase, SERVICES, LAUNCH_SERVICES, type Service } from "@/lib/supabase";
import { callApi } from "@/lib/api";
import { loginHref } from "@/lib/redirect";
import { LANGUAGES } from "@/lib/languages";

type Addr = { id: string; label: string | null; street: string | null; zip: string | null };
type Mine = { id: string; mode: "book" | "ask"; service: string; starts_at: string; hours: number; status: string; matched_count: number; replies: number; filled_name: string | null; booking_id: string | null };

const fld = "w-full rounded-xl border border-[#C9D6CC] bg-white px-3 py-2.5 text-base";
const lab = "grid gap-1 text-sm font-semibold";
const fmt = (s: string) => new Date(s).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function RequestPage() {
  const router = useRouter();
  const [addrs, setAddrs] = useState<Addr[]>([]);
  const [mine, setMine] = useState<Mine[]>([]);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<"book" | "ask">("book");
  const [service, setService] = useState<Service>("child");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [hours, setHours] = useState("2");
  const [heads, setHeads] = useState("1");
  const [addr, setAddr] = useState("");
  const [notes, setNotes] = useState("");
  const [maxRate, setMaxRate] = useState("");
  const [minRating, setMinRating] = useState("");
  const [language, setLanguage] = useState("");
  const [radius, setRadius] = useState("10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needCard, setNeedCard] = useState(false);
  const [done, setDone] = useState<{ matched: number } | null>(null);

  const load = useCallback(async () => {
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) return router.replace(loginHref());
    const [{ data: a }, r] = await Promise.all([
      supabase.from("seeker_addresses").select("id, label, street, zip, is_default").order("is_default", { ascending: false }),
      callApi<{ requests?: Mine[] }>("/api/open-requests", { action: "mine" }),
    ]);
    setAddrs((a ?? []) as Addr[]);
    setAddr((cur) => cur || (a?.[0]?.id as string) || "");
    setMine(r.data.requests ?? []);
    setReady(true);
  }, [router]);
  useEffect(() => { load(); }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setNeedCard(false); setDone(null);
    if (!date) return setError("Choose a date.");
    setBusy(true);
    const startsAt = new Date(`${date}T${time}`);
    const r = await callApi<{ matched?: number; needCard?: boolean }>("/api/open-requests", {
      action: "create", mode, service, starts_at: startsAt.toISOString(), hours: Number(hours), head_count: Number(heads), address_id: addr, notes,
      max_rate: maxRate, min_rating: minRating, language, radius_miles: Number(radius),
    });
    setBusy(false);
    if (!r.ok) { setNeedCard(!!r.data.needCard); return setError(r.data.error ?? "Something went wrong."); }
    setDone({ matched: r.data.matched ?? 0 });
    setNotes("");
    load();
  }
  async function act(id: string, action: "cancel" | "close") {
    await callApi("/api/open-requests", { action, id });
    load();
  }

  const peopleLabel = service === "pet" ? "How many pets" : service === "child" ? "How many children" : service === "senior" ? "How many people" : "How many people";
  if (!ready) return <main className="flex-1"><SiteNav /><p className="p-8">Loading...</p></main>;

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-2xl px-5 py-10">
        <h1 className="font-display text-4xl">Post a request</h1>
        <p className="mt-2 text-lg text-[#5B6B5F]">Tell us what you need once. Matching caregivers who opted in get it right away.</p>

        <form onSubmit={submit} className="mt-6 grid gap-4 rounded-3xl border border-[#D9DFCB] bg-white p-5 sm:p-7">
          <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Request type">
            {([["book", "Book the first caregiver who accepts"], ["ask", "Ask a question and get replies"]] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => setMode(id)} className={`rounded-2xl px-3 py-3 text-left text-sm font-semibold ${mode === id ? "bg-[#107C65] text-white" : "border border-[#C9D6CC] bg-white"}`}>{label}</button>
            ))}
          </div>
          <p className="-mt-2 text-sm text-[#5B6B5F]">{mode === "book" ? "The first matching caregiver to accept gets the booking, and your card is charged then." : "Matching caregivers can message you. You choose who to book. Nothing is charged."}</p>

          <label className={lab}>Service
            <select className={fld} value={service} onChange={(e) => setService(e.target.value as Service)}>
              {LAUNCH_SERVICES.map((s) => <option key={s} value={s}>{SERVICES[s]}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={lab}>Date<input type="date" className={fld} value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} required /></label>
            <label className={lab}>Start time<input type="time" className={fld} value={time} onChange={(e) => setTime(e.target.value)} required /></label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className={lab}>Hours<input type="number" step="0.5" min="0.5" max="12" className={fld} value={hours} onChange={(e) => setHours(e.target.value)} /></label>
            <label className={lab}>{peopleLabel}<input type="number" min="1" max="10" className={fld} value={heads} onChange={(e) => setHeads(e.target.value)} /></label>
          </div>
          <label className={lab}>Where
            {addrs.length ? (
              <select className={fld} value={addr} onChange={(e) => setAddr(e.target.value)}>
                {addrs.map((a) => <option key={a.id} value={a.id}>{a.label || a.street || "Address"}{a.zip ? ` (${a.zip})` : ""}</option>)}
              </select>
            ) : <span className="font-normal">Add an address first in <Link className="underline" href="/settings">Settings</Link>.</span>}
          </label>
          <label className={lab}>Details for the caregiver <span className="font-normal text-[#5B6B5F]">(optional)</span>
            <textarea className={fld} rows={3} maxLength={600} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={mode === "ask" ? "What would you like to ask?" : "Anything they should know"} />
          </label>

          <fieldset className="grid gap-3 rounded-2xl bg-[#F3F7F3] p-4">
            <legend className="px-1 text-sm font-bold">Who should see it</legend>
            <div className="grid grid-cols-2 gap-3">
              <label className={lab}>Minimum rating
                <select className={fld} value={minRating} onChange={(e) => setMinRating(e.target.value)}>
                  <option value="">Any</option><option value="4">4.0 and up</option><option value="4.5">4.5 and up</option><option value="4.8">4.8 and up</option>
                </select>
              </label>
              <label className={lab}>Top price per hour
                <input type="number" min="1" className={fld} value={maxRate} onChange={(e) => setMaxRate(e.target.value)} placeholder="No limit" />
              </label>
              <label className={lab}>Language
                <select className={fld} value={language} onChange={(e) => setLanguage(e.target.value)}>
                  <option value="">Any</option>{LANGUAGES.map((l) => <option key={l}>{l}</option>)}
                </select>
              </label>
              <label className={lab}>Within
                <select className={fld} value={radius} onChange={(e) => setRadius(e.target.value)}>
                  {[3, 5, 10, 20, 30].map((m) => <option key={m} value={m}>{m} miles</option>)}
                </select>
              </label>
            </div>
          </fieldset>

          {error && <p role="alert" className="font-semibold text-red-700">{error} {needCard && <Link className="underline" href="/settings/payment">Add a card</Link>}</p>}
          {done && <p role="status" className="rounded-xl bg-[#E3F1EA] p-3 font-semibold text-[#0B4F40]">{done.matched ? `Sent to ${done.matched} caregiver${done.matched === 1 ? "" : "s"}. We'll tell you as soon as someone answers.` : "No caregiver matches yet. Try a bigger distance or a higher price limit. It stays open for 3 days, and we'll tell new matching caregivers."}</p>}
          <button disabled={busy || !addr} className="rounded-full bg-[#E0662F] px-8 py-3.5 text-lg font-bold text-white disabled:opacity-60">{busy ? "Posting..." : "Post request"}</button>
        </form>

        {mine.length > 0 && (
          <div className="mt-10">
            <h2 className="font-display text-2xl">Your requests</h2>
            <ul className="mt-4 grid gap-3">
              {mine.map((m) => (
                <li key={m.id} className="rounded-2xl border border-[#D9DFCB] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b>{SERVICES[m.service as Service] ?? m.service}</b>
                    <span className={`rounded-full px-3 py-0.5 text-sm font-bold ${m.status === "filled" ? "bg-[#E3F1EA] text-[#0B4F40]" : m.status === "open" ? "bg-[#FFF1E4] text-[#B4421A]" : "bg-[#EEF3EE] text-[#5B6B5F]"}`}>{m.status === "filled" ? "Booked" : m.status === "open" ? "Waiting" : m.status === "expired" ? "Expired" : m.status === "closed" ? "Closed" : "Cancelled"}</span>
                  </div>
                  <p className="text-[#5B6B5F]">{fmt(m.starts_at)}, {m.hours} hr. {m.mode === "book" ? "Book first to accept" : "Ask for replies"}.</p>
                  {m.status === "filled" && <p className="mt-1 font-semibold">{m.filled_name} accepted. <Link className="underline" href="/settings/bookings">See booking</Link></p>}
                  {m.status === "open" && (
                    <p className="mt-1 text-sm">Sent to {m.matched_count}. {m.mode === "ask" ? <>{m.replies} repl{m.replies === 1 ? "y" : "ies"}. <Link className="underline" href="/settings/messages">Read messages</Link></> : null}</p>
                  )}
                  {m.status === "open" && <button className="mt-2 text-sm font-semibold underline" onClick={() => act(m.id, m.mode === "book" ? "cancel" : "close")}>{m.mode === "book" ? "Cancel request" : "Close request"}</button>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </main>
  );
}
