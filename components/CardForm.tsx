"use client";

import { useEffect, useMemo, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, CardElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { callApi } from "@/lib/api";

const pk = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";
const stripePromise = pk ? loadStripe(pk) : null;

export type SavedCard = { brand: string; last4: string };
export type ChosenCard = { id: string; brand: string; last4: string };

// Our own card form: Stripe's secure fields, styled to match the site.
export default function CardForm({ onSaved = () => {}, onCancel, label = "Save card", booking }: { onSaved?: (c: SavedCard | null) => void; onCancel?: () => void; label?: string; booking?: { onPick: (c: ChosenCard, keep: boolean) => void; busy?: boolean } }) {
  const [secret, setSecret] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    (async () => {
      const r = await callApi<{ client_secret?: string }>("/api/stripe/setup-intent");
      if (r.ok && r.data.client_secret) setSecret(r.data.client_secret);
      else setErr(r.data.error ?? "Could not open the card form. Please try again.");
    })();
  }, []);
  const options = useMemo(() => ({
    clientSecret: secret,
    fonts: [{ cssSrc: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&display=swap" }],
    appearance: {
      theme: "stripe" as const,
      variables: {
        fontFamily: "DM Sans, system-ui, sans-serif",
        colorPrimary: "#107C65",
        colorText: "#26332B",
        colorBackground: "#FFFFFF",
        colorDanger: "#B4421A",
        borderRadius: "12px",
        spacingUnit: "4px",
      },
      rules: {
        ".Input": { border: "1px solid #D9DFCB", padding: "12px 14px", boxShadow: "none" },
        ".Input:focus": { border: "1px solid #107C65", boxShadow: "0 0 0 3px rgba(16,124,101,.18)" },
        ".Label": { fontWeight: "600", color: "#26332B" },
      },
    },
  }), [secret]);

  if (!stripePromise) return <p role="alert" className="text-red-700">Card payments are not set up yet.</p>;
  if (err) return <p role="alert" className="text-red-700">{err}</p>;
  if (!secret) return <p className="text-[#5B6B5F]">Loading secure card form...</p>;
  return (
    <Elements stripe={stripePromise} options={{ fonts: options.fonts }}>
      <Inner secret={secret} onSaved={onSaved} onCancel={onCancel} label={label} booking={booking} />
    </Elements>
  );
}

function Inner({ secret, onSaved, onCancel, label, booking }: { secret: string; onSaved: (c: SavedCard | null) => void; onCancel?: () => void; label: string; booking?: { onPick: (c: ChosenCard, keep: boolean) => void; busy?: boolean } }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [keepCard, setKeepCard] = useState(true);

  async function save(keep = true) {
    if (!stripe || !elements) return;
    setBusy(true);
    setErr("");
    const card = elements.getElement(CardElement);
    if (!card) { setBusy(false); return; }
    const { error, setupIntent } = await stripe.confirmCardSetup(secret, { payment_method: { card } });
    if (error || !setupIntent) {
      setErr(error?.message ?? "Could not save the card.");
      setBusy(false);
      return;
    }
    const r = await callApi<{ card: SavedCard | null; paymentMethod: ChosenCard | null }>("/api/stripe/sync", { setup_intent: setupIntent.id, keep });
    setBusy(false);
    if (booking) {
      if (r.ok && r.data.paymentMethod) booking.onPick(r.data.paymentMethod, keep);
      else setErr("The card was verified but we couldn't use it. Please try again.");
      return;
    }
    if (r.ok && r.data.card) onSaved(r.data.card);
    else setErr("The card was verified but we couldn't save it. Please try again.");
  }

  return (
    <div className="grid gap-3">
      <div className="rounded-xl border border-[#D9DFCB] bg-white px-3.5 py-3.5"><CardElement options={{ hidePostalCode: false, style: { base: { fontFamily: "DM Sans, system-ui, sans-serif", fontSize: "16px", color: "#26332B", "::placeholder": { color: "#8A968C" } }, invalid: { color: "#B4421A" } } }} /></div>
      {err && <p role="alert" className="text-sm font-semibold text-red-700">{err}</p>}
      {booking ? (
        <div className="grid gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-[#26332B]">
            <input type="checkbox" className="h-4 w-4 accent-[#107C65]" checked={keepCard} onChange={(e) => setKeepCard(e.target.checked)} />
            Save this card for future bookings
          </label>
          <button type="button" disabled={busy || booking.busy || !stripe} onClick={() => save(keepCard)} className="rounded-full bg-[#E0662F] px-6 py-3 text-lg font-semibold text-white disabled:opacity-60">{busy || booking.busy ? "Please wait..." : "Book now"}</button>
          {onCancel && <button type="button" onClick={onCancel} className="font-semibold text-[#107C65] underline">Cancel</button>}
        </div>
      ) : (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy || !stripe} onClick={() => save()} className="rounded-full bg-[#E0662F] px-6 py-3 text-lg font-semibold text-white disabled:opacity-60">{busy ? "Saving..." : label}</button>
        {onCancel && <button type="button" onClick={onCancel} className="font-semibold text-[#107C65] underline">Cancel</button>}
      </div>
      )}
      <p className="text-sm text-[#5B6B5F]">Secured by Stripe. We never see your card number. You are charged only when the caregiver accepts.</p>
    </div>
  );
}
