"use client";

import { useEffect, useState } from "react";
import { callApi } from "@/lib/api";
import CardForm from "@/components/CardForm";

const btn = "h-12 rounded-full border border-[#107C65] px-6 text-base font-bold text-[#107C65] disabled:opacity-60";

export default function Payment() {
  const [card, setCard] = useState<{ brand: string; last4: string } | null>(null);
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    (async () => {
      const sid = new URLSearchParams(window.location.search).get("session_id");
      const r = await callApi<{ card: { brand: string; last4: string } | null }>("/api/stripe/sync", sid ? { session_id: sid } : {});
      if (r.ok) setCard(r.data.card ?? null);
      if (window.location.search) window.history.replaceState(null, "", "/settings/payment");
      setReady(true);
    })();
  }, []);

  return (
    <div className="rounded-2xl border border-[#E3E8D8] bg-white p-6 sm:p-9">
      <h1 className="text-2xl font-bold">Payment</h1>
      <p className="mt-1.5 text-[#5B6B5F]">Saved securely by Stripe. You are charged only when a caregiver accepts your request.</p>
      {!ready ? <p className="mt-6 text-[#5B6B5F]">Loading...</p> : (
        <div className="mt-6 grid gap-6">
          <div className="flex items-center gap-4 rounded-2xl border border-[#E3E8D8] p-5">
            <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg bg-[#0B4F40] text-[13px] font-bold tracking-wider text-white">{card ? card.brand.slice(0, 4).toUpperCase() : "CARD"}</div>
            <div className="min-w-0 flex-1">{card ? (<><p className="text-lg font-bold">{card.brand} ending {card.last4}</p><p className="text-[15px] text-[#5B6B5F]">Used for your bookings</p></>) : <p className="text-[#5B6B5F]">No card saved yet.</p>}</div>
          </div>
          {editing ? (
            <div className="max-w-md"><CardForm label={card ? "Save new card" : "Save card"} onSaved={(c) => { setCard(c); setEditing(false); }} onCancel={() => setEditing(false)} /></div>
          ) : (
            <div><button onClick={() => setEditing(true)} className={btn}>{card ? "Change card" : "Add a card"}</button></div>
          )}
        </div>
      )}
    </div>
  );
}
