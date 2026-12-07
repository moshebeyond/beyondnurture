"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";
import { BADGES, badgeName } from "@/lib/media";

type Item = { id: string; kind: "video" | "badge"; badge_type: string | null; label: string | null; status: "pending" | "approved" | "rejected"; reject_reason: string | null; url: string | null };

const TONE = { pending: "bg-[#FCEBCB] text-[#8A5A00]", approved: "bg-[#DDF1E6] text-[#0B5F4D]", rejected: "bg-[#FADCD4] text-[#9C2F0E]" };
const WORD = { pending: "Waiting for approval", approved: "Approved", rejected: "Not approved" };

// Optional intro video and certificate badges. Everything waits for admin approval.
export default function MediaManager() {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [type, setType] = useState("cpr");
  const [label, setLabel] = useState("");

  const load = useCallback(async () => {
    const r = await callApi<{ items: Item[] }>("/api/provider/media", { action: "list" });
    if (r.ok) setItems(r.data.items);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function upload(kind: "video" | "badge", file: File) {
    setBusy(kind); setMsg("");
    const u = await callApi<{ path: string; token: string }>("/api/provider/media", { action: "upload_url", kind, contentType: file.type, size: file.size });
    if (!u.ok) { setBusy(""); return setMsg(u.data.error ?? "Could not upload."); }
    const { error } = await supabase.storage.from("caregiver-media").uploadToSignedUrl(u.data.path, u.data.token, file, { contentType: file.type });
    if (error) { setBusy(""); return setMsg("The upload failed. Please try again."); }
    const s = await callApi("/api/provider/media", { action: "submit", kind, path: u.data.path, badge_type: type, label });
    setBusy("");
    if (!s.ok) return setMsg(s.data.error ?? "Could not save.");
    setMsg("Sent. We will review it soon, and it appears on your profile once approved.");
    setLabel("");
    load();
  }
  async function remove(id: string) {
    if (!confirm("Remove this?")) return;
    await callApi("/api/provider/media", { action: "delete", id });
    load();
  }

  const video = items.find((i) => i.kind === "video");
  const badges = items.filter((i) => i.kind === "badge");
  const chip = (i: Item) => <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[i.status]}`}>{WORD[i.status]}</span>;

  return (
    <div className="grid gap-3 sm:col-span-2">
      <div className="rounded-2xl border border-[#BFD3C7] bg-white p-5">
        <div className="flex flex-wrap items-center gap-2"><p className="text-lg font-bold">Intro video</p><span className="text-xs font-semibold text-[#5B6B5F]">Optional</span></div>
        <p className="mt-1 text-sm text-[#5B6B5F]">A short hello (30 to 60 seconds, under 50 MB) helps families feel comfortable. We review every video before it shows on your profile.</p>
        {video && (
          <div className="mt-3">
            {video.url && <video src={video.url} controls preload="metadata" className="max-h-64 rounded-xl bg-black" />}
            <div className="mt-2 flex flex-wrap items-center gap-2">{chip(video)}<button onClick={() => remove(video.id)} className="text-sm font-semibold text-red-700 underline">Remove</button></div>
            {video.status === "rejected" && video.reject_reason && <p className="mt-1 text-sm text-red-700">{video.reject_reason}</p>}
          </div>
        )}
        <label className="mt-3 inline-block cursor-pointer rounded-full border border-[#107C65] px-5 py-2 text-sm font-semibold text-[#107C65]">
          {busy === "video" ? "Uploading..." : video ? "Replace video" : "Upload a video"}
          <input type="file" accept="video/mp4,video/quicktime,video/webm" className="hidden" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload("video", f); }} />
        </label>
      </div>

      <div className="rounded-2xl border border-[#BFD3C7] bg-white p-5">
        <div className="flex flex-wrap items-center gap-2"><p className="text-lg font-bold">Badges</p><span className="text-xs font-semibold text-[#5B6B5F]">Optional</span></div>
        <p className="mt-1 text-sm text-[#5B6B5F]">Upload a photo or PDF of a certificate or license. Only our team sees the file. Once approved, the badge appears on your profile.</p>
        {badges.length > 0 && (
          <ul className="mt-3 grid gap-2">
            {badges.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-[#F3F7F3] px-3 py-2">
                <span className="font-semibold">{badgeName(b.badge_type, b.label)}</span>{chip(b)}
                {b.status === "rejected" && b.reject_reason && <span className="text-sm text-red-700">{b.reject_reason}</span>}
                <button onClick={() => remove(b.id)} className="ml-auto text-sm font-semibold text-red-700 underline">Remove</button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-xl border border-[#D9DFCB] bg-white px-3 py-2.5">
            {Object.entries(BADGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          {type === "other" && <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Name of certificate" className="rounded-xl border border-[#D9DFCB] px-3 py-2.5" />}
          <label className="cursor-pointer rounded-full border border-[#107C65] px-5 py-2 text-sm font-semibold text-[#107C65]">
            {busy === "badge" ? "Uploading..." : "Upload certificate"}
            <input type="file" accept="image/jpeg,image/png,application/pdf" className="hidden" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload("badge", f); }} />
          </label>
        </div>
      </div>
      {msg && <p role="status" className="text-sm font-semibold text-[#107C65]">{msg}</p>}
    </div>
  );
}
