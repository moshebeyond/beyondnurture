"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type R = { rating: number; comment: string | null; created_at: string; service: string | null };

// Caregivers can open the public reviews other caregivers have left about a customer.
export default function SeekerReviewsModal({ customerId, name, onClose }: { customerId: string; name: string; onClose: () => void }) {
  const [rows, setRows] = useState<R[] | null>(null);
  useEffect(() => {
    supabase.rpc("seeker_reviews_list", { p_customer: customerId }).then(({ data }) => setRows((data ?? []) as R[]));
  }, [customerId]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3"><h3 className="font-display text-2xl">Reviews of {name}</h3><button onClick={onClose} aria-label="Close" className="rounded-full bg-[#EEF3EE] px-3 py-1 text-xl font-bold">×</button></div>
        {rows === null && <p className="mt-4 text-[#5B6B5F]">Loading...</p>}
        {rows && rows.length === 0 && <p className="mt-4 text-[#5B6B5F]">No public reviews yet.</p>}
        <div className="mt-3 grid gap-3">
          {(rows ?? []).map((r, i) => (
            <div key={i} className="rounded-xl border border-[#E3E8D8] p-3">
              <p className="font-semibold"><span className="text-[#E0A21A]">{"★".repeat(r.rating)}</span><span className="text-[#D9DFCB]">{"★".repeat(5 - r.rating)}</span> <span className="ml-1 text-sm font-normal text-[#5B6B5F]">{new Date(r.created_at).toLocaleDateString([], { dateStyle: "medium" })}</span></p>
              {r.comment && <p className="mt-1">{r.comment}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
