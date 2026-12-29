"use client";
import HoursSelect from "@/components/HoursSelect";

import { useState } from "react";
import { callApi } from "@/lib/api";
import { SERVICES, type Service } from "@/lib/supabase";

// A caregiver sends one customer a private offer: their own price and time, ignoring their usual calendar.
export function PrivateOfferButton({ customerId, customerName, listings }: { customerId: string; customerName: string; listings: { id: string; service: Service; hourly_rate: number }[] }) {
  const [open, setOpen] = useState(false);
  const [listing, setListing] = useState(listings[0]?.id ?? "");
  const [when, setWhen] = useState("");
  const [hours, setHours] = useState("2");
  const [rate, setRate] = useState(listings[0] ? String(listings[0].hourly_rate) : "");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const inp = "rounded-xl border border-[#D9DFCB] bg-white px-3 py-2 font-normal";

  async function send() {
    setMsg("");
    if (!when) return setMsg("Choose a date and time.");
    setBusy(true);
    const r = await callApi("/api/offers", { action: "create", customer_id: customerId, listing_id: listing, starts_at: new Date(when).toISOString(), hours: Number(hours), hourly_rate: Number(rate), notes });
    setBusy(false);
    if (!r.ok) return setMsg(r.data.error ?? "Could not send the offer.");
    setMsg("Offer sent. They'll be notified.");
    setTimeout(() => { setOpen(false); setMsg(""); }, 1500);
  }
  if (!listings.length) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-full border border-[#107C65] px-4 py-2 font-semibold text-[#107C65]">Make a private offer</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-3xl">Private offer for {customerName}</h3>
            <p className="mt-1 text-sm text-[#5B6B5F]">Set your own price and time. It works even outside your usual hours. If they accept, the booking is confirmed and their card is charged right away.</p>
            <label className="mt-4 grid gap-1 font-semibold">Service
              <select className={inp} value={listing} onChange={(e) => { setListing(e.target.value); const l = listings.find((x) => x.id === e.target.value); if (l) setRate(String(l.hourly_rate)); }}>
                {listings.map((l) => <option key={l.id} value={l.id}>{SERVICES[l.service]}</option>)}
              </select>
            </label>
            <label className="mt-3 grid gap-1 font-semibold">Date and time
              <input type="datetime-local" className={inp} value={when} onChange={(e) => setWhen(e.target.value)} />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="grid gap-1 font-semibold">Hours
                <HoursSelect className={inp} value={hours} onChange={(v) => setHours(String(v))} />
              </label>
              <label className="grid gap-1 font-semibold">Price per hour ($)
                <input className={inp} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
              </label>
            </div>
            <label className="mt-3 grid gap-1 font-semibold">Note (optional)
              <textarea className={inp} rows={3} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
            {msg && <p role="status" className="mt-3 text-sm font-semibold text-[#107C65]">{msg}</p>}
            <div className="mt-5 flex gap-2">
              <button type="button" disabled={busy} onClick={send} className="rounded-full bg-[#107C65] px-6 py-2.5 font-semibold text-white disabled:opacity-60">{busy ? "Sending…" : "Send offer"}</button>
              <button type="button" onClick={() => setOpen(false)} className="rounded-full border border-[#BFD3C7] px-6 py-2.5 font-semibold">Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
