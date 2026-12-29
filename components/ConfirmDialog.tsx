"use client";

import { useEffect } from "react";

export type Ask = { title: string; body: string; confirm: string; keep?: string; run: () => void | Promise<void> } | null;

// A full pop-up that makes the person confirm before something that can't be undone.
export default function ConfirmDialog({ ask, onClose }: { ask: Ask; onClose: () => void }) {
  useEffect(() => {
    if (!ask) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [ask, onClose]);
  if (!ask) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="cd-title" className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 id="cd-title" className="font-display text-2xl text-[#26332B]">{ask.title}</h2>
        <p className="mt-2 text-[#5B6B5F]">{ask.body}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button autoFocus onClick={onClose} className="rounded-full border border-[#C9D6CC] px-5 py-2.5 font-semibold">{ask.keep ?? "Keep it"}</button>
          <button onClick={async () => { onClose(); await ask.run(); }} className="rounded-full bg-[#B4421A] px-5 py-2.5 font-semibold text-white">{ask.confirm}</button>
        </div>
      </div>
    </div>
  );
}
