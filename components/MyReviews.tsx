"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type R = { rating: number; comment: string | null; created_at: string; reviewer: string };

// The caregiver's own public reviews (only the ones whose 7-day window has closed).
export default function MyReviews({ providerId }: { providerId: string }) {
  const [rows, setRows] = useState<R[] | null>(null);
  useEffect(() => {
    if (!providerId) return;
    supabase.rpc("provider_reviews", { p_provider: providerId }).then(({ data }) => setRows((data ?? []) as R[]));
  }, [providerId]);
  const avg = rows && rows.length ? (rows.reduce((t, r) => t + r.rating, 0) / rows.length).toFixed(1) : null;
  return (
    <div id="reviews" className="mt-6 scroll-mt-24 overflow-hidden rounded-2xl border border-[#BFD3C7] bg-white">
      <div className="px-5 py-4">
        <h2 className="font-display text-2xl">Your reviews{avg ? ` · ★ ${avg} (${rows!.length})` : ""}</h2>
        <p className="text-sm text-[#5B6B5F]">A review becomes public 7 days after the job ends, so both sides can write theirs freely.</p>
      </div>
      <div className="divide-y divide-[#EEF0E6] border-t border-[#DCE6DE]">
        {rows === null && <p className="px-5 py-4 text-[#5B6B5F]">Loading...</p>}
        {rows && rows.length === 0 && <p className="px-5 py-4 text-[#5B6B5F]">No public reviews yet.</p>}
        {(rows ?? []).map((r, i) => (
          <div key={i} className="px-5 py-4">
            <p className="font-semibold"><span className="text-[#E0A21A]">{"★".repeat(r.rating)}</span><span className="text-[#D9DFCB]">{"★".repeat(5 - r.rating)}</span> <span className="ml-2 text-sm font-normal text-[#5B6B5F]">{r.reviewer} · {new Date(r.created_at).toLocaleDateString([], { dateStyle: "medium" })}</span></p>
            {r.comment && <p className="mt-1">{r.comment}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
