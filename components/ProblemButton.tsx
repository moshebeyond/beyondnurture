"use client";

import { useState } from "react";
import { callApi } from "@/lib/api";

const REASONS = ["The caregiver didn't show up", "Left early or arrived very late", "Damage or theft", "I felt unsafe", "Not what we agreed", "Other"];

// Customer: report a problem with a booked job. This pauses the caregiver's payout until our team decides.
export function ProblemButton({ bookingId, name, onDone }: { bookingId: string; name: string; onDone?: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState(false);

  async function send() {
    if (!reason) return setMsg("Please choose what went wrong.");
    setBusy(true); setMsg("");
    const r = await callApi(`/api/bookings/${bookingId}/problem`, { reason, details });
    setBusy(false);
    if (!r.ok) return setMsg(r.data.error ?? "Could not send your report.");
    setDone(true);
  }
  function close() { const was = done; setOpen(false); setDone(false); setReason(""); setDetails(""); setMsg(""); if (was) onDone?.(); }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-full border border-[#B4421A] px-4 py-2 text-sm font-semibold text-[#B4421A]">Report a problem</button>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={close}>
          <div role="dialog" aria-modal="true" className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 text-[#26332B] sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            {done ? (
              <div className="grid gap-4">
                <h2 className="text-2xl font-extrabold">We&apos;re on it</h2>
                <p className="text-[#5B6B5F]">We paused {name.split(" ")[0]}&apos;s payment for this job while our team looks into it. We&apos;ll email you with what we decide. If you are in danger, call 911.</p>
                <button onClick={close} className="h-12 rounded-full bg-[#107C65] text-base font-bold text-white">Close</button>
              </div>
            ) : (
              <div className="grid gap-4">
                <h2 className="text-2xl font-extrabold">Report a problem</h2>
                <p className="text-sm text-[#5B6B5F]">This pauses {name.split(" ")[0]}&apos;s payment for this job until our team reviews it.</p>
                <label className="grid gap-1 font-semibold">What went wrong?
                  <select className="h-12 rounded-[10px] border border-[#C9D6CC] bg-white px-3 text-base font-normal" value={reason} onChange={(e) => setReason(e.target.value)}>
                    <option value="">Choose one</option>
                    {REASONS.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 font-semibold">Details <span className="text-sm font-normal text-[#5B6B5F]">Optional, but it helps</span>
                  <textarea rows={4} maxLength={2000} className="rounded-[10px] border border-[#C9D6CC] p-3 text-base font-normal" value={details} onChange={(e) => setDetails(e.target.value)} />
                </label>
                {msg && <p role="alert" className="text-[15px] font-semibold text-[#B4421A]">{msg}</p>}
                <div className="flex flex-wrap gap-3">
                  <button disabled={busy} onClick={send} className="h-12 rounded-full bg-[#B4421A] px-7 text-base font-bold text-white disabled:opacity-60">{busy ? "Sending..." : "Send report"}</button>
                  <button onClick={close} className="h-12 rounded-full border border-[#C9D6CC] px-7 text-base font-bold">Cancel</button>
                </div>
                <p className="text-xs text-[#5B6B5F]">In an emergency, call 911.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
