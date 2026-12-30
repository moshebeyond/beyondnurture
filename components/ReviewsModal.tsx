"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Review = { rating: number; comment: string | null; created_at: string; reviewer: string };

// Pop-up with a caregiver's most recent reviews. Opened from the star rating on cards and profiles.
export default function ReviewsModal({ providerId, caregiverId, name, onClose }: { providerId: string; caregiverId?: string | null; name: string; onClose: () => void }) {
  const [rows, setRows] = useState<Review[] | null>(null);
  useEffect(() => {
    let live = true;
    (caregiverId ? supabase.rpc("caregiver_reviews", { p_caregiver: caregiverId }) : supabase.rpc("provider_reviews", { p_provider: providerId })).then(({ data }) => {
      if (!live) return;
      const l = ((data ?? []) as Review[]).slice().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      setRows(l);
    });
    return () => { live = false; };
  }, [providerId, caregiverId]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const avg = rows && rows.length ? (rows.reduce((t, x) => t + x.rating, 0) / rows.length).toFixed(1) : null;
  return (
    <div role="dialog" aria-modal="true" aria-label={`Recent reviews for ${name}`} onClick={onClose} className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6">
      <div onClick={(e) => e.stopPropagation()} className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 text-[#26332B] sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold">Recent reviews</h2>
            <p className="text-[#5B6B5F]">{name}{avg ? ` · ★ ${avg} (${rows!.length})` : ""}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full border border-[#D9DFCB] px-3 py-1 text-lg font-semibold">×</button>
        </div>
        {rows === null ? (
          <p className="mt-4 text-[#5B6B5F]">Loading...</p>
        ) : rows.length === 0 ? (
          <p className="mt-4 text-[#5B6B5F]">No reviews yet.</p>
        ) : (
          <ul className="mt-4 grid gap-4">
            {rows.slice(0, 10).map((rv, i) => (
              <li key={i} className="border-b border-[#EEF0E6] pb-4 last:border-0 last:pb-0">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{rv.reviewer}</span>
                  <span className="text-sm text-[#5B6B5F]">{new Date(rv.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                </div>
                <p className="text-[#E0A21F]" aria-label={`${rv.rating} out of 5`}>{"★".repeat(rv.rating)}<span className="text-[#D9DFCB]">{"★".repeat(5 - rv.rating)}</span></p>
                {rv.comment && <p className="mt-1">{rv.comment}</p>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-[#5B6B5F]">Reviews are opinions of individual customers and are not verified or endorsed by Nurtche.</p>
      </div>
    </div>
  );
}
