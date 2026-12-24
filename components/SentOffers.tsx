"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";

type Offer = { id: string; starts_at: string; hours: number; hourly_rate: number; notes: string | null; status: string; expires_at: string | null; customer: { full_name: string | null } | null };

const LABEL: Record<string, [string, string]> = {
  offered: ["Waiting for customer", "bg-[#FCEBCB] text-[#8A5A00]"],
  accepted: ["Accepted", "bg-[#DDF1E6] text-[#0B5F4D]"],
  declined: ["Declined", "bg-[#F6E3D8] text-[#8A3B12]"],
  withdrawn: ["Withdrawn", "bg-[#EEF3EE] text-[#5B6B5F]"],
  expired: ["Expired", "bg-[#EEF3EE] text-[#5B6B5F]"],
};

// The private offers a caregiver has sent, with their current status.
export function SentOffers({ uid }: { uid: string }) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    const { data } = await supabase.from("private_offers").select("id, starts_at, hours, hourly_rate, notes, status, expires_at, customer:profiles!customer_id(full_name)").eq("provider_id", uid).order("created_at", { ascending: false }).limit(20);
    setOffers((data ?? []) as unknown as Offer[]);
  }, [uid]);
  useEffect(() => { if (uid) void load(); }, [uid, load]);
  if (!offers.length) return null;

  async function withdraw(id: string) {
    setBusy(id);
    await callApi("/api/offers", { action: "withdraw", id });
    setBusy("");
    void load();
  }

  return (
    <div className="mt-10">
      <h2 className="font-display text-3xl">Your private offers</h2>
      <p className="mt-1 text-sm text-[#5B6B5F]">Custom price and time offers you sent. When a customer accepts, it becomes a confirmed booking.</p>
      <div className="mt-4 grid gap-3">
        {offers.map((o) => {
          const expired = o.status === "offered" && o.expires_at && new Date(o.expires_at).getTime() < Date.now();
          const [text, cls] = LABEL[expired ? "expired" : o.status] ?? [o.status, "bg-[#EEF3EE] text-[#5B6B5F]"];
          return (
            <div key={o.id} className="rounded-2xl border border-[#D9DFCB] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-bold">Offer to {o.customer?.full_name ?? "customer"}</h3>
                <span className={`rounded-full px-3 py-1 text-sm font-semibold ${cls}`}>{text}</span>
              </div>
              <p className="mt-1 text-[#5B6B5F]">
                {new Date(o.starts_at).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} · {o.hours} hr · ${Number(o.hourly_rate).toFixed(2)}/hr · total ${(Number(o.hourly_rate) * Number(o.hours)).toFixed(2)}
              </p>
              {o.notes ? <p className="mt-1 text-sm">{o.notes}</p> : null}
              {o.status === "offered" && !expired ? (
                <button disabled={busy === o.id} onClick={() => withdraw(o.id)} className="mt-3 rounded-full border border-[#C9D6CC] bg-white px-4 py-2 text-sm font-semibold disabled:opacity-60">{busy === o.id ? "Withdrawing…" : "Withdraw offer"}</button>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
