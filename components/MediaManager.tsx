"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";
import { BADGES, badgeName } from "@/lib/media";

type Item = { id: string; kind: "video" | "badge"; badge_type: string | null; label: string | null; status: "pending" | "approved" | "rejected"; reject_reason: string | null; url: string | null };

const TONE = { pending: "bg-[#FCEBCB] text-[#8A5A00]", approved: "bg-[#DDF1E6] text-[#0B5F4D]", rejected: "bg-[#FADCD4] text-[#9C2F0E]" };
const WORD = { pending: "Waiting for approval", approved: "Approved", rejected: "Not approved" };

const MAX_SECONDS = 60;

// Record the intro video right here with the camera. Max 60 seconds; the caregiver can watch it and retake before sending.
function Recorder({ onUse, onClose }: { onUse: (f: File) => void; onClose: () => void }) {
  const live = useRef<HTMLVideoElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [err, setErr] = useState("");
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const [taken, setTaken] = useState<{ url: string; file: File } | null>(null);
  const [cams, setCams] = useState<{ id: string; label: string }[]>([]);
  const [camId, setCamId] = useState("");

  const stopCamera = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; }, []);
  const startCamera = useCallback(async (deviceId?: string) => {
    setErr("");
    stopCamera();
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("unsupported");
      const st = await navigator.mediaDevices.getUserMedia({ video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
      stream.current = st;
      setCamId(st.getVideoTracks()[0]?.getSettings().deviceId ?? deviceId ?? "");
      const all = await navigator.mediaDevices.enumerateDevices();
      setCams(all.filter((d) => d.kind === "videoinput").map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` })));
      if (live.current) { live.current.srcObject = st; live.current.play().catch(() => {}); }
    } catch (e) {
      setErr(e instanceof Error && e.message === "unsupported"
        ? "Recording isn't supported in this browser. Please use Upload a video instead."
        : "We couldn't open your camera. Please allow camera and microphone access in your browser, then try again.");
    }
  }, [stopCamera]);
  useEffect(() => {
    startCamera();
    return () => { stopCamera(); if (timer.current) clearInterval(timer.current); };
  }, [startCamera, stopCamera]);

  function start() {
    if (!stream.current) return;
    chunks.current = [];
    const types = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
    const mime = types.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
    const rec = new MediaRecorder(stream.current, mime ? { mimeType: mime } : undefined);
    rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
    rec.onstop = () => {
      const isMp4 = (rec.mimeType || mime).startsWith("video/mp4");
      const type = isMp4 ? "video/mp4" : "video/webm";
      const blob = new Blob(chunks.current, { type });
      setTaken({ url: URL.createObjectURL(blob), file: new File([blob], `intro.${isMp4 ? "mp4" : "webm"}`, { type }) });
      stopCamera();
    };
    recorder.current = rec;
    rec.start(1000);
    setSecs(0); setRecording(true);
    timer.current = setInterval(() => {
      setSecs((n) => {
        if (n + 1 >= MAX_SECONDS) stop();
        return n + 1;
      });
    }, 1000);
  }
  function stop() {
    if (timer.current) { clearInterval(timer.current); timer.current = null; }
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
    setRecording(false);
  }
  function retake() {
    if (taken) URL.revokeObjectURL(taken.url);
    setTaken(null); setSecs(0);
    startCamera(camId || undefined);
  }
  const mmss = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-display text-2xl">Record your intro video</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full bg-[#EEF3EE] px-3 py-1 text-xl font-bold">×</button>
        </div>
        <p className="mt-1 text-sm text-[#5B6B5F]">Say hello and tell families about yourself. Up to {MAX_SECONDS} seconds.</p>
        {!taken && !recording && cams.length > 1 && (
          <label className="mt-3 grid gap-1 text-sm font-semibold">Camera
            <select value={camId} onChange={(e) => { setCamId(e.target.value); startCamera(e.target.value); }} className="rounded-lg border border-[#C9D6CC] bg-white px-3 py-2 font-normal">
              {cams.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
        )}
        {err ? (
          <p role="alert" className="mt-4 rounded-xl bg-[#FADCD4] p-3 text-sm font-semibold text-[#9C2F0E]">{err}</p>
        ) : (
          <div className="relative mt-4 overflow-hidden rounded-2xl bg-black">
            {taken ? (
              <video
                key={taken.url}
                src={taken.url}
                controls
                playsInline
                autoPlay
                preload="auto"
                className="max-h-[60vh] min-h-[200px] w-full bg-black"
                onLoadedMetadata={(e) => {
                  // Browser-recorded WebM has no length in its header, which leaves the replay blank. Seeking to the end once fixes it.
                  const v = e.currentTarget;
                  if (v.duration === Infinity || Number.isNaN(v.duration)) {
                    v.currentTime = 1e101;
                    v.ontimeupdate = () => { v.ontimeupdate = null; v.currentTime = 0; v.play().catch(() => {}); };
                  }
                }}
              />
            ) : (
              <video ref={live} muted playsInline className="max-h-[60vh] w-full -scale-x-100" />
            )}
            {recording && <span className="absolute left-3 top-3 rounded-full bg-red-600 px-3 py-1 text-sm font-bold text-white">● {mmss} / 1:00</span>}
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {err ? (
            <button type="button" onClick={() => startCamera()} className="rounded-lg bg-[#107C65] px-4 py-2 font-semibold text-white">Try again</button>
          ) : taken ? (
            <>
              <button type="button" onClick={() => onUse(taken.file)} className="rounded-lg bg-[#107C65] px-4 py-2 font-semibold text-white">Use this video</button>
              <button type="button" onClick={retake} className="rounded-lg border border-[#107C65] px-4 py-2 font-semibold text-[#107C65]">Retake</button>
            </>
          ) : recording ? (
            <button type="button" onClick={stop} className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white">Stop recording</button>
          ) : (
            <button type="button" onClick={start} className="rounded-lg bg-[#107C65] px-4 py-2 font-semibold text-white">Start recording</button>
          )}
          <button type="button" onClick={onClose} className="px-2 font-semibold text-[#107C65] underline">Cancel</button>
        </div>
      </div>
    </div>
  );
}

// Optional intro video and certificate badges. Everything waits for admin approval.
export default function MediaManager() {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [type, setType] = useState("cpr");
  const [label, setLabel] = useState("");
  const [recording, setRecording] = useState(false);

  const [ownOnly, setOwnOnly] = useState(false);
  const load = useCallback(async () => {
    const r = await callApi<{ items: Item[] }>("/api/provider/media", { action: "list" });
    if (r.ok) setItems(r.data.items);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function upload(kind: "video" | "badge", file: File) {
    if (kind === "video" && !ownOnly) return setMsg("Please confirm the video is only about you.");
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
    <div className="divide-y divide-[#DCE6DE]">
      <div className="grid gap-3 py-5 sm:grid-cols-[260px_1fr]">
        <div><p className="font-semibold">Intro video <span className="ml-1 text-xs font-normal text-[#5B6B5F]">Optional</span></p><p className="mt-0.5 text-sm text-[#5B6B5F]">A short hello, 30 to 60 seconds, under 50 MB. It shows on your profile right away. It is only for introducing yourself: it must show and feature only you, with no other people, no children or clients, no links, phone numbers or ads. We may remove videos that break these rules.</p></div>
        <div>
          <label className="mb-3 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-[#107C65]" checked={ownOnly} onChange={(e) => setOwnOnly(e.target.checked)} /><span>I confirm this video is only an introduction of me. It shows no other people, no children and no clients, and has no links, contact details or ads.</span></label>
          {video && (
            <div className="mb-3">
              {video.url && <video src={video.url} controls controlsList="nodownload noremoteplayback" disablePictureInPicture preload="metadata" onContextMenu={(e) => e.preventDefault()} className="max-h-64 rounded-lg bg-black" />}
              <div className="mt-2 flex flex-wrap items-center gap-2">{chip(video)}<button type="button" onClick={() => remove(video.id)} className="text-sm font-semibold text-red-700 underline">Remove</button></div>
              {video.status === "rejected" && video.reject_reason && <p className="mt-1 text-sm text-red-700">{video.reject_reason}</p>}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={!!busy} onClick={() => setRecording(true)} className="rounded-lg bg-[#107C65] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{video ? "Record a new video" : "Record a video"}</button>
          <label className="inline-block cursor-pointer rounded-lg border border-[#107C65] px-4 py-2 text-sm font-semibold text-[#107C65]">
            {busy === "video" ? "Uploading..." : video ? "Replace video" : "Upload a video"}
            <input type="file" accept="video/mp4,video/quicktime,video/webm" className="hidden" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload("video", f); }} />
          </label>
          </div>
          {recording && <Recorder onClose={() => setRecording(false)} onUse={(f) => { setRecording(false); upload("video", f); }} />}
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
                  <button type="button" onClick={() => remove(b.id)} className="ml-auto text-sm font-semibold text-red-700 underline">Remove</button>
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
