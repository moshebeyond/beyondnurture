"use client";

import { useState } from "react";
import { callApi } from "@/lib/api";

const REASONS = ["Felt unsafe", "Harassment or inappropriate messages", "No-show or unreliable", "Asked to pay or book outside the app", "Fake profile or false information", "Other"];

export function ReportButton({ reportedId, name, bookingId, conversationId, className }: { reportedId: string; name: string; bookingId?: string; conversationId?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState(false);

  async function send() {
    if (!reason) return setMsg("Please choose a reason.");
    setBusy(true); setMsg("");
    const r = await callApi("/api/report", { reported_id: reportedId, booking_id: bookingId, conversation_id: conversationId, reason, details, from_listing: !bookingId && !conversationId });
    setBusy(false);
    if (!r.ok) return setMsg(r.data.error ?? "Could not send your report.");
    setDone(true);
  }
  function close() { setOpen(false); setDone(false); setReason(""); setDetails(""); setMsg(""); }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className ?? "text-sm font-semibold text-[#B4421A] underline"}>Report</button>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={close}>
          <div role="dialog" aria-modal="true" className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 text-[#26332B] sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            {done ? (
              <div className="grid gap-4">
                <h2 className="text-2xl font-extrabold">Thank you</h2>
                <p className="text-[#5B6B5F]">We received your report and our team will look into it. If you are in danger, call 911.</p>
                <button onClick={close} className="h-12 rounded-full bg-[#107C65] text-base font-bold text-white">Close</button>
              </div>
            ) : (
              <div className="grid gap-4">
                <h2 className="text-2xl font-extrabold">Report {name}</h2>
                <p className="text-sm text-[#5B6B5F]">Only our team sees this. {name.split(" ")[0]} is not told who reported them.</p>
                <label className="grid gap-1 font-semibold">What happened?
                  <select className="h-12 rounded-[10px] border border-[#C9D6CC] bg-white px-3 text-base font-normal" value={reason} onChange={(e) => setReason(e.target.value)}>
                    <option value="">Choose a reason</option>
                    {REASONS.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 font-semibold">Details <span className="text-sm font-normal text-[#5B6B5F]">Optional</span>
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
