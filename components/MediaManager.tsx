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
    <div className="mt-2 divide-y divide-[#DCE6DE] border-y border-[#DCE6DE]">
      <div className="grid gap-3 py-5 sm:grid-cols-[260px_1fr]">
        <div><p className="font-semibold">Intro video <span className="ml-1 text-xs font-normal text-[#5B6B5F]">Optional</span></p><p className="mt-0.5 text-sm text-[#5B6B5F]">A short hello, 30 to 60 seconds, under 50 MB. We review it before it shows on your profile.</p></div>
        <div>
          {video && (
            <div className="mb-3">
              {video.url && <video src={video.url} controls preload="metadata" className="max-h-64 rounded-lg bg-black" />}
              <div className="mt-2 flex flex-wrap items-center gap-2">{chip(video)}<button onClick={() => remove(video.id)} className="text-sm font-semibold text-red-700 underline">Remove</button></div>
              {video.status === "rejected" && video.reject_reason && <p className="mt-1 text-sm text-red-700">{video.reject_reason}</p>}
            </div>
          )}
          <label className="inline-block cursor-pointer rounded-lg border border-[#107C65] px-4 py-2 text-sm font-semibold text-[#107C65]">
            {busy === "video" ? "Uploading..." : video ? "Replace video" : "Upload a video"}
            <input type="file" accept="video/mp4,video/quicktime,video/webm" className="hidden" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload("video", f); }} />
          </label>
        </div>
      </div>

      <div className="grid gap-3 py-5 sm:grid-cols-[260px_1fr]">
        <div><p className="font-semibold">Badges <span className="ml-1 text-xs font-normal text-[#5B6B5F]">Optional</span></p><p className="mt-0.5 text-sm text-[#5B6B5F]">Upload a certificate or license as a photo or PDF. Only our team sees the file. Approved badges show on your profile.</p></div>
        <div>
          {badges.length > 0 && (
            <ul className="mb-3 grid gap-2">
              {badges.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-2 border-b border-[#EEF3EE] pb-2">
                  <span className="font-semibold">{badgeName(b.badge_type, b.label)}</span>{chip(b)}
                  {b.status === "rejected" && b.reject_reason && <span className="text-sm text-red-700">{b.reject_reason}</span>}
                  <button onClick={() => remove(b.id)} className="ml-auto text-sm font-semibold text-red-700 underline">Remove</button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-lg border border-[#C9D6CC] bg-white px-3 py-2">
              {Object.entries(BADGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            {type === "other" && <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Name of certificate" className="rounded-lg border border-[#C9D6CC] px-3 py-2" />}
            <label className="cursor-pointer rounded-lg border border-[#107C65] px-4 py-2 text-sm font-semibold text-[#107C65]">
              {busy === "badge" ? "Uploading..." : "Upload certificate"}
              <input type="file" accept="image/jpeg,image/png,application/pdf" className="hidden" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload("badge", f); }} />
            </label>
          </div>
        </div>
      </div>
      {msg && <p role="status" className="py-3 text-sm font-semibold text-[#107C65]">{msg}</p>}
    </div>
  );
}
