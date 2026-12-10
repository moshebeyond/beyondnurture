"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useSettings } from "./ctx";

const input = "h-12 w-full rounded-[10px] border border-[#C9D6CC] bg-white px-3.5 text-base text-[#26332B]";

export default function Account() {
  const { uid, email } = useSettings();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [zip, setZip] = useState("");
  const [msg, setMsg] = useState("");
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    {
      const { data: p } = await supabase.from("profiles").select("full_name, phone").eq("id", uid).maybeSingle();
      setName(p?.full_name ?? ""); setPhone(p?.phone ?? "");
      const { data: a } = await supabase.from("user_private").select("phone, street, city, state, zip").eq("id", uid).maybeSingle();
      setPhone(p?.phone || a?.phone || ""); setStreet(a?.street ?? ""); setCity(a?.city ?? ""); setStateCode(a?.state ?? ""); setZip(a?.zip ?? "");
      setReady(true);
    }
  }, [uid]);

  useEffect(() => { void (async () => { await load(); })(); }, [load]);

  async function save() {
    setMsg("");
    if (!name.trim()) return setMsg("Please enter your name.");
    if (zip.trim() && !/^\d{5}$/.test(zip.trim())) return setMsg("Please enter a 5-digit ZIP code.");
    const ph = phone.trim() || null;
    const { error: e2 } = await supabase.from("user_private").upsert({ id: uid, phone: ph, street: street.trim(), city: city.trim(), state: stateCode.trim().toUpperCase(), zip: zip.trim() }, { onConflict: "id" });
    const { data: done, error: e1 } = await supabase.from("profiles").update({ full_name: name.trim(), phone: ph }).eq("id", uid).select("id");
    const error = e1 || e2 || (done && done.length === 0 ? { message: "no row" } : null);
    if (error) console.error("account save", error);
    if (error) return setMsg("Could not save: " + (error.message ?? "please try again") + ".");
    await load();
    setEditing(false);
    setMsg("Saved.");
  }

  return (
    <div className="rounded-2xl border border-[#E3E8D8] bg-white p-6 sm:p-9">
      <h1 className="text-2xl font-bold">Account</h1>
      <p className="mt-1.5 text-[#5B6B5F]">Caregivers see your name. Your phone and address stay private and are only shared with a caregiver once they confirm your booking.</p>
      {!ready ? <p className="mt-6 text-[#5B6B5F]">Loading...</p> : !editing ? (
        <div className="mt-6 grid gap-5">
          <Row label="Name" value={name} />
          <Row label="Phone" value={phone} />
          <Row label="Address" value={[street, [city, [stateCode, zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join("\n")} />
          <Row label="Email" value={email} note="This is how you log in." />
          <div className="flex flex-wrap items-center gap-4 border-t border-[#EEF0E6] pt-5">
            <button onClick={() => { setMsg(""); setEditing(true); }} className="h-12 rounded-full bg-[#107C65] px-7 text-base font-bold text-white">Edit</button>
            {msg && <span role="status" className="text-[15px] font-semibold text-[#107C65]">{msg}</span>}
          </div>
        </div>
      ) : (
        <div className="mt-6 grid gap-6">
          <label className="grid gap-2 text-[15px] font-semibold">Name<input className={input} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="grid gap-2 text-[15px] font-semibold"><span>Phone <span className="font-normal text-[#5B6B5F]">Optional</span></span><input className={input} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <div className="grid gap-4">
            <label className="grid gap-2 text-[15px] font-semibold">Street address<input className={input} autoComplete="street-address" value={street} onChange={(e) => setStreet(e.target.value)} /></label>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <label className="grid gap-2 text-[15px] font-semibold">City<input className={input} autoComplete="address-level2" value={city} onChange={(e) => setCity(e.target.value)} /></label>
              <label className="grid gap-2 text-[15px] font-semibold">State<input className={input} maxLength={2} autoComplete="address-level1" value={stateCode} onChange={(e) => setStateCode(e.target.value)} /></label>
              <label className="grid gap-2 text-[15px] font-semibold">ZIP<input className={input} maxLength={5} inputMode="numeric" autoComplete="postal-code" value={zip} onChange={(e) => setZip(e.target.value)} /></label>
            </div>
            <span className="text-sm font-normal text-[#5B6B5F]">Private until a caregiver confirms your booking. Your ZIP pre-fills Find care.</span>
          </div>
          <div className="grid gap-2 text-[15px] font-semibold">Email
            <div className="flex h-12 items-center rounded-[10px] bg-[#F3F1EA] px-3.5 text-base font-normal text-[#5B6B5F]">{email}</div>
            <span className="text-sm font-normal text-[#5B6B5F]">This is how you log in.</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 border-t border-[#EEF0E6] pt-5">
            <button onClick={save} className="h-12 rounded-full bg-[#107C65] px-7 text-base font-bold text-white">Save changes</button>
            <button onClick={() => { setEditing(false); setMsg(""); load(); }} className="h-12 rounded-full border border-[#C9D6CC] px-7 text-base font-bold text-[#26332B]">Cancel</button>
            {msg && <span role="status" className="text-[15px] font-semibold text-[#107C65]">{msg}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="grid gap-1">
      <span className="text-sm font-semibold text-[#5B6B5F]">{label}</span>
      <span className="whitespace-pre-line break-words text-base">{value || <span className="text-[#8A968C]">Not added</span>}</span>
      {note && <span className="text-sm text-[#5B6B5F]">{note}</span>}
    </div>
  );
}
