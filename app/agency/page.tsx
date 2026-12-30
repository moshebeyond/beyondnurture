"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteNav from "../SiteNav";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";
import { SERVICES } from "@/lib/supabase";
import LanguagePicker from "@/components/LanguagePicker";

type Data = {
  agencyId?: string;
  agency: { name: string; fee_pct: number | null; payoutsEnabled: boolean; status: string } | null;
  caregivers: CG[];
  listings: { id: string; caregiver_id: string; service: string; hourly_rate: number }[];
  stats: { jobs: number; gross: number; fees: number; net: number };
};
type CG = { id: string; name: string; phone: string | null; active: boolean; photo_url: string | null; bio: string | null; languages: string[] };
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
  const agencyId = d.agencyId;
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
          <p className="mt-1 text-sm text-[#5B6B5F]">Families search your caregivers by name and see an &ldquo;Agency verified&rdquo; badge instead of your agency name. Requests, messages and support all come to you.</p>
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
          <p className="mt-1 text-sm text-[#5B6B5F]">Each caregiver has their own public profile that families can search and book, with a photo, about, languages, services and rates. Families see an &ldquo;Agency verified&rdquo; badge, not your agency name. Requests, messages and payouts all come to you.</p>
          {people.length === 0 && <p className="mt-2 text-sm text-[#8A5A00]">Add at least one caregiver to start getting requests.</p>}
          <div className="mt-3 space-y-3">
            {people.map((c) => <CaregiverEditor key={c.id} c={c} listings={d.listings.filter((l) => l.caregiver_id === c.id)} agencyId={agencyId} reload={load} onRemove={() => remove(c.id)} />)}
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Caregiver name" className="rounded-xl border border-[#D9DFCB] px-4 py-2" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (optional, private)" className="rounded-xl border border-[#D9DFCB] px-4 py-2" />
            <button disabled={busy} onClick={add} className={`${btn} disabled:opacity-60`}>Add</button>
          </div>
          {error && <p className="mt-2 text-sm font-semibold text-[#B4421A]">{error}</p>}
        </div>
      </main>
    </>
  );
}

function CaregiverEditor({ c, listings, agencyId, reload, onRemove }: { c: CG; listings: { id: string; service: string; hourly_rate: number }[]; agencyId?: string; reload: () => void; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(c.name);
  const [phone, setPhone] = useState(c.phone ?? "");
  const [bio, setBio] = useState(c.bio ?? "");
  const [langs, setLangs] = useState<string[]>(c.languages ?? []);
  const [svc, setSvc] = useState("child");
  const [rate, setRate] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const input = "rounded-xl border border-[#D9DFCB] px-3 py-2";
  async function save() {
    setBusy(true); setMsg("");
    const r = await callApi("/api/agency/caregivers", { action: "update", id: c.id, name, phone, bio, languages: langs });
    setBusy(false);
    setMsg(r.ok ? "Saved." : r.data.error ?? "Could not save.");
    if (r.ok) reload();
  }
  async function addService() {
    setMsg("");
    const r = await callApi("/api/agency/caregivers", { action: "set_service", id: c.id, service: svc, rate: Number(rate) });
    if (!r.ok) return setMsg(r.data.error ?? "Could not save.");
    setRate(""); reload();
  }
  async function rmService(id: string) { await callApi("/api/agency/caregivers", { action: "remove_service", listing_id: id }); reload(); }
  async function photo(file: File) {
    if (!agencyId) return;
    setBusy(true); setMsg("");
    try {
      const bmp = await createImageBitmap(file);
      const side = Math.min(bmp.width, bmp.height), out = Math.min(512, side);
      const cv = document.createElement("canvas"); cv.width = out; cv.height = out;
      cv.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, out, out);
      const blob = await new Promise<Blob>((res, rej) => cv.toBlob((x) => (x ? res(x) : rej(new Error("encode"))), "image/jpeg", 0.85));
      const path = `${agencyId}/cg-${c.id}.jpg`;
      const { error } = await supabase.storage.from("avatars").upload(path, blob, { upsert: true, contentType: "image/jpeg" });
      if (error) throw error;
      const url = `${supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
      const r = await callApi("/api/agency/caregivers", { action: "update", id: c.id, photo_url: url });
      setMsg(r.ok ? "Photo updated." : r.data.error ?? "Could not save the photo.");
      if (r.ok) reload();
    } catch { setMsg("We couldn't use that picture. Please choose a JPG, PNG or WebP photo."); }
    setBusy(false);
  }
  return (
    <div className="rounded-xl border border-[#EEF0E6] p-3">
      <div className="flex items-center gap-3">
        {c.photo_url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={c.photo_url} alt="" className="h-12 w-12 rounded-full object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E0662F] text-lg font-semibold text-white">{c.name.charAt(0).toUpperCase()}</div>}
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[#26332B]">{c.name}</p>
          <p className="text-xs text-[#5B6B5F]">{listings.length ? listings.map((l) => `${SERVICES[l.service as keyof typeof SERVICES]} $${l.hourly_rate}/hr`).join(" · ") : "No services yet, so families can't find them"}</p>
        </div>
        <button onClick={() => setOpen(!open)} className="text-sm font-semibold text-[#107C65] underline">{open ? "Close" : "Edit profile"}</button>
      </div>
      {open && (
        <div className="mt-3 space-y-3 border-t border-[#EEF0E6] pt-3 text-sm">
          <label className="block"><span className="font-semibold">Photo</span> <input type="file" accept="image/*" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void photo(f); }} className="mt-1 block" /></label>
          <div className="grid gap-2 sm:grid-cols-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name families see" className={input} />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (private)" className={input} />
          </div>
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={4} maxLength={1500} placeholder="About this caregiver: experience, personality, what families can expect" className={`w-full ${input}`} />
          <div><p className="mb-1 font-semibold">Languages spoken</p><LanguagePicker value={langs} onChange={setLangs} /></div>
          <div>
            <p className="mb-1 font-semibold">Services and hourly rates</p>
            {listings.map((l) => <div key={l.id} className="flex items-center justify-between border-t border-[#EEF0E6] py-1"><span>{SERVICES[l.service as keyof typeof SERVICES]} · ${l.hourly_rate}/hr</span><button onClick={() => rmService(l.id)} className="text-[#B4421A] underline">Remove</button></div>)}
            <div className="mt-2 flex flex-wrap gap-2">
              <select value={svc} onChange={(e) => setSvc(e.target.value)} className={input}>{(["child", "senior", "pet", "house"] as const).map((k) => <option key={k} value={k}>{SERVICES[k]}</option>)}</select>
              <input value={rate} inputMode="decimal" onChange={(e) => setRate(e.target.value.replace(/[^\d.]/g, ""))} placeholder="$ per hour" className={`w-28 ${input}`} />
              <button onClick={addService} className="rounded-lg border border-[#107C65] px-3 py-2 font-semibold text-[#107C65]">Add service</button>
            </div>
            <p className="mt-1 text-xs text-[#5B6B5F]">Hours, extra options and notice can be fine-tuned from My listings.</p>
          </div>
          <div className="flex items-center gap-3">
            <button disabled={busy} onClick={save} className="rounded-lg bg-[#107C65] px-4 py-2 font-semibold text-white disabled:opacity-60">Save profile</button>
            <button onClick={onRemove} className="text-[#B4421A] underline">Remove caregiver</button>
            {msg && <span className="font-semibold text-[#107C65]">{msg}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
