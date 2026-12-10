"use client";

import { useCallback, useEffect, useState } from "react";
import { callApi } from "@/lib/api";
import CardForm from "@/components/CardForm";

type Card = { id: string; brand: string; last4: string; exp_month: number; exp_year: number; isDefault: boolean };
const btn = "h-12 rounded-full border border-[#107C65] px-6 text-base font-bold text-[#107C65] disabled:opacity-60";
const small = "rounded-lg border border-[#D9DFCB] px-3 py-1.5 text-sm font-semibold hover:bg-[#EEF3EE] disabled:opacity-60";
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function Payment() {
  const [cards, setCards] = useState<Card[]>([]);
  const [ready, setReady] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async (body: Record<string, unknown> = {}) => {
    const r = await callApi<{ cards: Card[] }>("/api/stripe/cards", body);
    if (r.ok) { setCards(r.data.cards ?? []); setError(""); }
    else setError(r.data.error ?? "Could not load your cards.");
  }, []);

  useEffect(() => {
    (async () => {
      // Coming back from a Stripe page: make sure the new card is picked up first.
      const sid = new URLSearchParams(window.location.search).get("session_id");
      if (sid) await callApi("/api/stripe/sync", { session_id: sid });
      await refresh();
      if (window.location.search) window.history.replaceState(null, "", "/settings/payment");
      setReady(true);
    })();
  }, [refresh]);

  const act = async (id: string, action: "make_default" | "remove") => {
    if (action === "remove" && !confirm("Remove this card?")) return;
    setBusy(id + action);
    await refresh({ action, id });
    setBusy("");
  };

  return (
    <div className="rounded-2xl border border-[#E3E8D8] bg-white p-6 sm:p-9">
      <h1 className="text-2xl font-bold">Payment</h1>
      <p className="mt-1.5 text-[#5B6B5F]">Saved securely by Stripe. You are charged only when a caregiver accepts your request, using your default card.</p>
      {!ready ? <p className="mt-6 text-[#5B6B5F]">Loading...</p> : (
        <div className="mt-6 grid gap-4">
          {error && <p role="alert" className="text-red-700">{error}</p>}
          {cards.length === 0 && <p className="rounded-2xl border border-dashed border-[#D9DFCB] p-5 text-[#5B6B5F]">No card saved yet.</p>}
          {cards.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#E3E8D8] p-5">
              <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg bg-[#0B4F40] text-[13px] font-bold tracking-wider text-white">{c.brand.slice(0, 4).toUpperCase()}</div>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold">{cap(c.brand)} ending {c.last4} {c.isDefault && <span className="ml-1 rounded-full bg-[#E3F1EA] px-2.5 py-0.5 align-middle text-xs font-bold text-[#0B4F40]">Default</span>}</p>
                <p className="text-[15px] text-[#5B6B5F]">Expires {String(c.exp_month).padStart(2, "0")}/{String(c.exp_year).slice(-2)}</p>
              </div>
              <div className="flex gap-2">
                {!c.isDefault && <button disabled={!!busy} onClick={() => act(c.id, "make_default")} className={small}>{busy === c.id + "make_default" ? "..." : "Make default"}</button>}
                <button disabled={!!busy} onClick={() => act(c.id, "remove")} className={`${small} text-[#B4421A]`}>{busy === c.id + "remove" ? "..." : "Remove"}</button>
              </div>
            </div>
          ))}
          {adding ? (
            <div className="max-w-md"><CardForm label="Save card" onSaved={async () => { setAdding(false); await refresh(); }} onCancel={() => setAdding(false)} /></div>
          ) : (
            <div><button onClick={() => setAdding(true)} className={btn}>{cards.length ? "Add another card" : "Add a card"}</button></div>
          )}
        </div>
      )}
    </div>
  );
}
