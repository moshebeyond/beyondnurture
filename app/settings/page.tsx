"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";
import { loginHref } from "@/lib/redirect";
import CardForm from "@/components/CardForm";

export default function Settings() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [card, setCard] = useState<{ brand: string; last4: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [isProv, setIsProv] = useState(false);
  const [idOk, setIdOk] = useState(false);
  const [idStatus, setIdStatus] = useState("");
  const [pay, setPay] = useState<{ payoutsEnabled: boolean; hasConnect: boolean } | null>(null);

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return router.replace(loginHref());
      const sid = new URLSearchParams(window.location.search).get("session_id");
      const r = await callApi<{ card: { brand: string; last4: string } | null }>("/api/stripe/sync", sid ? { session_id: sid } : {});
      if (r.ok) {
        setCard(r.data.card ?? null);
        setPay(r.data as unknown as { payoutsEnabled: boolean; hasConnect: boolean });
      }
      const { data: pp } = await supabase.from("provider_profiles").select("id_verified").eq("id", s.session.user.id).maybeSingle();
      if (pp) {
        setIsProv(true);
        setIdOk(!!pp.id_verified);
        const idr = await callApi<{ status: string }>("/api/stripe/identity/sync", {});
        if (idr.ok) { setIdStatus(idr.data.status); if (idr.data.status === "verified") setIdOk(true); }
      }
      if (window.location.search) window.history.replaceState(null, "", "/settings");
      setLoading(false);
    })();
  }, [router]);

  async function openStripe(path: "/api/stripe/identity" | "/api/stripe/connect") {
    setError("");
    setBusy(true);
    const r = await callApi<{ url?: string }>(path);
    if (r.ok && r.data.url) window.location.href = r.data.url;
    else {
      setError(r.data.error ?? "Could not open the secure page. Please try again.");
      setBusy(false);
    }
  }

  async function openCard() {
    setError("");
    setBusy(true);
    const r = await callApi<{ url?: string }>("/api/stripe/card", { return_to: "/settings" });
    if (r.ok && r.data.url) window.location.href = r.data.url;
    else {
      setError(r.data.error ?? "Could not open the secure card page. Please try again.");
      setBusy(false);
    }
  }

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-xl px-6 py-10">
        <h1 className="text-4xl font-extrabold">Settings</h1>
        {loading ? (
          <p className="mt-6 text-[#5B6B5F]">Loading...</p>
        ) : (
          <div className="mt-6 rounded-2xl border border-[#D9DFCB] bg-white p-6">
            <h2 className="text-xl font-bold">Payment card</h2>
            {card ? (
              <p className="mt-2 font-semibold text-[#107C65]">Saved: {card.brand} ending {card.last4}</p>
            ) : (
              <p className="mt-2 text-[#5B6B5F]">No card saved yet.</p>
            )}
            <p className="mt-1 text-sm text-[#5B6B5F]">Your card is saved securely by Stripe. You are charged only when a caregiver accepts your request.</p>
            {editing ? (
              <div className="mt-4"><CardForm label={card ? "Save new card" : "Save card"} onSaved={(c) => { setCard(c); setEditing(false); }} onCancel={() => setEditing(false)} /></div>
            ) : (
              <button onClick={() => setEditing(true)} className="mt-4 rounded-full bg-[#107C65] px-5 py-2.5 font-semibold text-white">
                {card ? "Change card" : "Add a card"}
              </button>
            )}
          </div>
        )}
        {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
      </section>
    </main>
  );
}
