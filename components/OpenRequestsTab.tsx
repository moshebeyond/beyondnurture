"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { callApi } from "@/lib/api";
import { SERVICES, type Service } from "@/lib/supabase";
import { useUnread, markRead } from "@/lib/useUnread";

type Req = { id: string; mode: "book" | "ask"; service: string; starts_at: string; hours: number; head_count: number; notes: string | null; zip: string | null; rate: number; total: number; miles: number | null; replied: boolean };
const fmt = (s: string) => new Date(s).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// Caregiver side of open requests: opt in, then accept (first wins) or reply to what matches.
export default function OpenRequestsTab() {
  const [optin, setOptin] = useState<boolean | null>(null);
  const [reqs, setReqs] = useState<Req[]>([]);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [replying, setReplying] = useState("");
  const [text, setText] = useState("");
  const un = useUnread();

  const load = useCallback(async () => {
    const r = await callApi<{ optin?: boolean; requests?: Req[] }>("/api/open-requests", { action: "inbox" });
    if (r.ok) { setOptin(!!r.data.optin); setReqs(r.data.requests ?? []); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  useEffect(() => {
    const ids = un.items.filter((n) => n.kind === "open_request").map((n) => n.id);
    if (ids.length) { const t = setTimeout(() => markRead(ids), 3000); return () => clearTimeout(t); }
  }, [un.items]);

  async function toggle(on: boolean) {
    setOptin(on); setMsg("");
    await callApi("/api/open-requests", { action: "optin", on });
    load();
  }
  async function accept(id: string) {
    setBusy(id); setMsg("");
    const r = await callApi("/api/open-requests", { action: "accept", id });
    setBusy("");
    setMsg(r.ok ? "You got it! The booking is confirmed. See it under Requests." : (r.data.error ?? "Could not accept."));
    load();
  }
  async function reply(id: string) {
    setBusy(id); setMsg("");
    const r = await callApi("/api/open-requests", { action: "reply", id, body: text });
    setBusy("");
    if (r.ok) { setReplying(""); setText(""); setMsg("Sent. The family can answer you in Messages."); } else setMsg(r.data.error ?? "Could not send.");
    load();
  }

  return (
    <div className="grid gap-5">
      <div className="rounded-2xl border border-[#D9DFCB] bg-white p-5">
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5" checked={!!optin} onChange={(e) => toggle(e.target.checked)} />
          <span><b className="text-lg">Get open requests</b><br /><span className="text-[#5B6B5F]">Families post what they need. If it fits your listing, price, distance and notice, you get an alert. For booking requests, the first caregiver to accept gets the job.</span></span>
        </label>
      </div>
      {msg && <p role="status" className="rounded-xl bg-[#E3F1EA] p-3 font-semibold text-[#0B4F40]">{msg}</p>}
      {optin && reqs.length === 0 && <p className="rounded-2xl border border-[#D9DFCB] bg-white p-5 text-[#5B6B5F]">Nothing open that matches you right now. We'll alert you when something does.</p>}
      {optin && reqs.map((r) => (
        <article key={r.id} className="rounded-2xl border border-[#D9DFCB] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold">{SERVICES[r.service as Service] ?? r.service}</h3>
            <span className={`rounded-full px-3 py-0.5 text-sm font-bold ${r.mode === "book" ? "bg-[#FFF1E4] text-[#B4421A]" : "bg-[#E3F1EA] text-[#0B4F40]"}`}>{r.mode === "book" ? "First to accept wins" : "Asking for replies"}</span>
          </div>
          <p className="mt-1">{fmt(r.starts_at)}, {r.hours} hr, {r.head_count} {r.service === "pet" ? "pet" : "person"}{r.head_count === 1 ? "" : "s"}{r.zip ? `, ZIP ${r.zip}` : ""}{r.miles != null ? `, about ${r.miles} mi away` : ""}</p>
          <p className="mt-1 font-semibold">${r.rate.toFixed(2)}/hr, about ${r.total.toFixed(2)} before fees</p>
          {r.notes && <p className="mt-2 rounded-xl bg-[#F3F7F3] p-3 text-[#26332B]">{r.notes}</p>}
          {r.mode === "book" ? (
            <button disabled={busy === r.id} onClick={() => accept(r.id)} className="mt-3 rounded-full bg-[#107C65] px-7 py-2.5 font-bold text-white disabled:opacity-60">{busy === r.id ? "Accepting..." : "Accept this job"}</button>
          ) : r.replied ? (
            <p className="mt-3 font-semibold text-[#0B4F40]">You replied. <Link className="underline" href="/messages?as=caregiver">Open messages</Link></p>
          ) : replying === r.id ? (
            <div className="mt-3 grid gap-2">
              <textarea className="w-full rounded-xl border border-[#C9D6CC] p-3" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Say hello and answer their question" />
              <div className="flex gap-3"><button disabled={busy === r.id || !text.trim()} onClick={() => reply(r.id)} className="rounded-full bg-[#107C65] px-6 py-2 font-bold text-white disabled:opacity-60">Send reply</button><button onClick={() => setReplying("")} className="font-semibold underline">Cancel</button></div>
            </div>
          ) : (
            <button onClick={() => { setReplying(r.id); setText(""); }} className="mt-3 rounded-full bg-[#107C65] px-7 py-2.5 font-bold text-white">Reply</button>
          )}
        </article>
      ))}
    </div>
  );
}
