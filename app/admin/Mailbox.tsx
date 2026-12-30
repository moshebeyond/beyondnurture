"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Btn, Drawer, Loading, adminApi, field, useAdminData, when } from "./ui";

type MailRow = { id: string; direction: "in" | "out"; message_id: string | null; from_addr: string; to_addr: string; subject: string; body_text: string | null; is_read: boolean; created_at: string };
type MailData = { mail: MailRow[]; sendReady: boolean; receiveReady: boolean };
type Thread = { key: string; addr: string; name: string; subject: string; msgs: MailRow[]; last: MailRow; unread: number };
type Props = { toast: (m: string) => void; refreshBadges?: () => void };

const addrOf = (s: string) => (s.match(/<([^>]+)>/)?.[1] ?? s).split(",")[0].trim().toLowerCase();
const nameOf = (s: string) => {
  const n = s.match(/^\s*"?([^"<]+?)"?\s*</)?.[1]?.trim();
  if (n) return n;
  const local = addrOf(s).split("@")[0].replace(/[._-]+/g, " ");
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : s;
};
const normSubject = (s: string) => s.replace(/^((re|fwd?|fw)\s*:\s*)+/i, "").trim().toLowerCase();
const AVATARS = ["#107C65", "#B4421A", "#1C4E80", "#8A5A00", "#6A3FA0", "#0B4F40"];
const colorOf = (s: string) => AVATARS[[...s].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATARS.length];

function shortTime(iso: string) {
  const d = new Date(iso), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" });
}

// Split a reply into what the person wrote and the older messages quoted under it.
function splitQuoted(text: string) {
  const lines = text.split("\n");
  let cut = lines.findIndex((l) => /^\s*>/.test(l) || /^\s*On .{5,250} wrote:\s*$/.test(l) || /^\s*-{2,}\s*Original Message\s*-{2,}/i.test(l));
  if (cut === 0) cut = -1;
  if (cut < 0) return { fresh: text.trim(), quoted: "" };
  return { fresh: lines.slice(0, cut).join("\n").trim(), quoted: lines.slice(cut).join("\n").trim() };
}

function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return <span style={{ width: size, height: size, background: colorOf(name) }} className="flex shrink-0 items-center justify-center rounded-full font-bold text-white">{(name.trim()[0] ?? "?").toUpperCase()}</span>;
}

type Att = { filename: string; content: string; size: number };
function useAttachments() {
  const [files, setFiles] = useState<Att[]>([]);
  const [err, setErr] = useState("");
  const MAX = 3 * 1024 * 1024;
  const pick = async (list: FileList | null) => {
    if (!list) return;
    setErr("");
    const next = [...files];
    for (const f of Array.from(list)) {
      if (next.reduce((n, x) => n + x.size, 0) + f.size > MAX) { setErr("Attachments are too big. Keep them under 3 MB total."); break; }
      const buf = new Uint8Array(await f.arrayBuffer());
      let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      next.push({ filename: f.name, content: btoa(bin), size: f.size });
    }
    setFiles(next);
  };
  return { files, err, setErr, pick, remove: (i: number) => setFiles(files.filter((_, j) => j !== i)), clear: () => setFiles([]) };
}

function Files({ at }: { at: ReturnType<typeof useAttachments> }) {
  return (
    <>
      {at.files.map((f, i) => (
        <p key={i} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-sm"><span className="truncate">{f.filename} <span className="text-[#5B6B5F]">({Math.max(1, Math.round(f.size / 1024))} KB)</span></span><button type="button" className="font-semibold text-[#B4421A]" onClick={() => at.remove(i)}>Remove</button></p>
      ))}
    </>
  );
}

export function Mailbox({ toast, refreshBadges }: Props) {
  const { data, error, loading, reload } = useAdminData<MailData>("mailbox");
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "unread" | "read" | "waiting" | "sent">("all");
  const [compose, setCompose] = useState(false);
  const [showQuoted, setShowQuoted] = useState<Record<string, boolean>>({});
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { const t = setInterval(reload, 60000); return () => clearInterval(t); }, [reload]);

  const threads = useMemo<Thread[]>(() => {
    const map = new Map<string, MailRow[]>();
    for (const m of data?.mail ?? []) {
      const addr = addrOf(m.direction === "in" ? m.from_addr : m.to_addr);
      const key = `${addr}|${normSubject(m.subject || "")}`;
      map.set(key, [...(map.get(key) ?? []), m]);
    }
    const out: Thread[] = [];
    for (const [key, list] of map) {
      const msgs = [...list].sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at));
      const inc = msgs.find((m) => m.direction === "in");
      const first = inc ?? msgs[0];
      const raw = first.direction === "in" ? first.from_addr : first.to_addr;
      const subj = (msgs.find((m) => m.subject)?.subject ?? "").replace(/^((re|fwd?|fw)\s*:\s*)+/i, "").trim();
      out.push({ key, addr: addrOf(raw), name: nameOf(raw), subject: subj || "(no subject)", msgs, last: msgs[msgs.length - 1], unread: msgs.filter((m) => m.direction === "in" && !m.is_read).length });
    }
    return out.sort((a, b) => +new Date(b.last.created_at) - +new Date(a.last.created_at));
  }, [data]);

  const shown = threads.filter((t) => {
    if (filter === "unread" && t.unread === 0) return false;
    if (filter === "read" && (t.unread > 0 || !t.msgs.some((m) => m.direction === "in"))) return false;
    if (filter === "sent" && !t.msgs.some((m) => m.direction === "out")) return false;
    if (filter === "waiting" && t.last.direction !== "in") return false;
    const s = q.trim().toLowerCase();
    return !s || `${t.name} ${t.addr} ${t.subject} ${t.msgs.map((m) => m.body_text ?? "").join(" ")}`.toLowerCase().includes(s);
  });
  const unreadTotal = threads.reduce((n, t) => n + t.unread, 0);
  const waiting = threads.filter((t) => t.last.direction === "in").length;
  const readCount = threads.filter((t) => t.unread === 0 && t.msgs.some((m) => m.direction === "in")).length;
  const sentCount = threads.filter((t) => t.msgs.some((m) => m.direction === "out")).length;
  const cur = threads.find((t) => t.key === sel) ?? null;

  const open = async (t: Thread) => {
    setSel(t.key);
    const ids = t.msgs.filter((m) => m.direction === "in" && !m.is_read).map((m) => m.id);
    if (ids.length) { await adminApi("mailbox_read_many", { ids, read: true }); reload(); refreshBadges?.(); }
  };
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [sel, cur?.msgs.length]);

  const markUnread = async () => {
    if (!cur) return;
    const last = [...cur.msgs].reverse().find((m) => m.direction === "in");
    if (!last) return;
    await adminApi("mailbox_read_many", { ids: [last.id], read: false });
    setSel(null); reload(); refreshBadges?.();
  };
  const del = async () => {
    if (!cur || !confirm(`Delete this whole conversation with ${cur.name}? This can't be undone.`)) return;
    const r = await adminApi("mailbox_delete_many", { ids: cur.msgs.map((m) => m.id) });
    toast(r.ok ? "Deleted." : r.data.error ?? "Failed");
    setSel(null); reload(); refreshBadges?.();
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl">Email <span className="text-xl text-[#5B6B5F]">hello@nurtche.com</span></h1>
        <Btn tone="main" onClick={() => setCompose(true)}>New email</Btn>
      </div>
      <Loading error={error} loading={loading && !data} />
      {data && (!data.receiveReady || !data.sendReady) && (
        <div className="rounded-2xl border border-[#F0C98A] bg-[#FFF6E3] p-4 text-sm">
          <b>Setup not finished.</b> {!data.receiveReady && "Receiving is waiting on RESEND_WEBHOOK_SECRET. "}{!data.sendReady && "Sending is waiting on RESEND_API_KEY. "}Add them in Vercel, then redeploy.
        </div>
      )}
      {data && (
        <div className="grid overflow-hidden rounded-2xl border border-[#D5DFD6] bg-white lg:h-[calc(100vh-190px)] lg:min-h-[520px] lg:grid-cols-[360px_1fr]">
          {/* Conversation list */}
          <div className={`flex min-h-0 flex-col border-[#D5DFD6] lg:border-r ${cur ? "hidden lg:flex" : "flex"}`}>
            <div className="grid gap-2 border-b border-[#E3EAE4] p-3">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search conversations..." className={field} />
              <div className="flex flex-wrap gap-1.5">
                {([["all", `All ${threads.length}`], ["unread", `Unread ${unreadTotal}`], ["read", `Read ${readCount}`], ["waiting", `Needs reply ${waiting}`], ["sent", `Sent ${sentCount}`]] as const).map(([id, label]) => (
                  <button key={id} onClick={() => setFilter(id)} className={`rounded-full px-3 py-1 text-sm font-semibold ${filter === id ? "bg-[#0B4F40] text-white" : "border border-[#BFD3C7] bg-white"}`}>{label}</button>
                ))}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto lg:max-h-none max-h-[70vh]">
              {shown.map((t) => {
                const snippet = splitQuoted(t.last.body_text ?? "").fresh.replace(/\s+/g, " ") || (t.last.body_text ?? "").replace(/\s+/g, " ");
                return (
                  <button key={t.key} onClick={() => open(t)} className={`flex w-full gap-3 border-b border-[#EEF3EE] border-l-4 px-4 py-3 text-left hover:bg-[#F3F7F3] ${sel === t.key ? "bg-[#E3F1EA]" : t.unread ? "bg-[#FFF8F0]" : ""} ${t.unread ? "border-l-[#E0662F]" : "border-l-transparent"}`}>
                    <Avatar name={t.name} />
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="flex items-center justify-between gap-2">
                        <span className={`truncate ${t.unread ? "font-bold" : "font-semibold text-[#4C5A50]"}`}>{t.name}</span>
                        <span className="flex shrink-0 items-center gap-1.5 text-xs text-[#5B6B5F]">
                          {t.unread > 0 ? <span className="rounded-full bg-[#E0662F] px-2 py-0.5 font-bold text-white">{t.unread} new</span> : t.msgs.some((m) => m.direction === "in") ? <span>Read</span> : <span className="rounded-full bg-[#E3F1EA] px-2 py-0.5 font-semibold text-[#0B4F40]">Sent</span>}
                          {shortTime(t.last.created_at)}
                        </span>
                      </span>
                      <span className={`truncate text-sm ${t.unread ? "font-semibold" : ""}`}>{t.subject}</span>
                      <span className="flex items-center gap-2">
                        <span className="line-clamp-1 flex-1 text-sm text-[#5B6B5F]">{t.last.direction === "out" ? "You: " : ""}{snippet}</span>
                                                {t.msgs.length > 1 && <span className="shrink-0 rounded-full bg-[#E8ECE6] px-1.5 text-xs font-semibold text-[#4C5A50]">{t.msgs.length}</span>}
                      </span>
                    </span>
                  </button>
                );
              })}
              {shown.length === 0 && <p className="p-6 text-center text-[#5B6B5F]">{threads.length === 0 ? "No emails yet." : filter === "sent" ? "No sent emails match." : filter === "unread" ? "Nothing unread. You're all caught up." : "No conversations match."}</p>}
            </div>
          </div>

          {/* Conversation */}
          <div className={`min-h-0 flex-col ${cur ? "flex" : "hidden lg:flex"} max-lg:h-[80vh]`}>
            {!cur ? (
              <div className="m-auto p-8 text-center text-[#5B6B5F]"><p className="font-display text-2xl text-[#26332B]">Pick a conversation</p><p>Replies show up here as a chat, newest at the bottom.</p></div>
            ) : (
              <>
                <div className="flex items-center gap-3 border-b border-[#E3EAE4] px-4 py-3">
                  <button className="rounded-lg border border-[#BFD3C7] px-2.5 py-1 text-sm font-semibold lg:hidden" onClick={() => setSel(null)}>Back</button>
                  <Avatar name={cur.name} />
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">{cur.name} <span className="font-normal text-[#5B6B5F]">{cur.addr}</span></p><p className="truncate text-sm text-[#5B6B5F]">{cur.subject}</p></div>
                  <Btn small onClick={markUnread}>Mark unread</Btn>
                  <Btn small tone="danger" onClick={del}>Delete</Btn>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto bg-[#F6F9F6] px-4 py-4">
                  <div className="mx-auto grid max-w-3xl gap-4">
                    {cur.msgs.map((m) => {
                      const mine = m.direction === "out";
                      const { fresh, quoted } = splitQuoted(m.body_text ?? "");
                      const body = fresh || (m.body_text ?? "").trim();
                      return (
                        <div key={m.id} className={`flex gap-2 ${mine ? "justify-end" : ""}`}>
                          {!mine && <Avatar name={cur.name} size={32} />}
                          <div className={`max-w-[85%] ${mine ? "text-right" : ""}`}>
                            <div className={`whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-left ${mine ? "rounded-br-md bg-[#107C65] text-white" : "rounded-bl-md border border-[#D5DFD6] bg-white"}`}>{body || "(no content)"}</div>
                            {quoted && fresh && (
                              <>
                                <button className="mt-1 text-xs font-semibold text-[#5B6B5F]" onClick={() => setShowQuoted({ ...showQuoted, [m.id]: !showQuoted[m.id] })}>{showQuoted[m.id] ? "Hide earlier message" : "Show earlier message"}</button>
                                {showQuoted[m.id] && <div className="mt-1 whitespace-pre-wrap break-words rounded-xl border border-dashed border-[#BFD3C7] bg-white/70 p-3 text-left text-sm text-[#5B6B5F]">{quoted}</div>}
                              </>
                            )}
                            <p className="mt-1 text-xs text-[#5B6B5F]">{mine ? "You · " : ""}{when(m.created_at)}</p>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={endRef} />
                  </div>
                </div>
                <ReplyBox key={cur.key} thread={cur} onSent={() => { toast("Sent."); reload(); }} />
              </>
            )}
          </div>
        </div>
      )}
      {compose && <Compose onClose={() => setCompose(false)} onSent={() => { setCompose(false); toast("Sent."); reload(); }} />}
    </div>
  );
}

function ReplyBox({ thread, onSent }: { thread: Thread; onSent: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const at = useAttachments();
  const lastIn = [...thread.msgs].reverse().find((m) => m.direction === "in");
  const subject = /^re:/i.test(thread.subject) ? thread.subject : `Re: ${thread.subject}`;
  const send = useCallback(async () => {
    if (!text.trim() || busy) return;
    setBusy(true); setErr("");
    const r = await adminApi("mailbox_send", { to: thread.addr, subject, text, in_reply_to: lastIn?.message_id ?? null, attachments: at.files.map(({ filename, content }) => ({ filename, content })) });
    setBusy(false);
    if (r.ok) { setText(""); at.clear(); onSent(); } else setErr(r.data.error ?? "Couldn't send.");
  }, [text, busy, thread.addr, subject, lastIn, at, onSent]);
  return (
    <div className="grid gap-2 border-t border-[#E3EAE4] bg-white p-3">
      <textarea className={field} rows={3} value={text} placeholder={`Reply to ${thread.name}...`} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") send(); }} />
      <Files at={at} />
      {(err || at.err) && <p role="alert" className="text-sm text-red-700">{err || at.err}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Btn tone="main" disabled={busy || !text.trim()} onClick={send}>{busy ? "Sending..." : "Send reply"}</Btn>
        <label className="inline-flex cursor-pointer rounded-lg border border-[#BFD3C7] bg-white px-3 py-2 text-sm font-semibold">Attach<input type="file" multiple className="hidden" onChange={(e) => { at.pick(e.target.files); e.target.value = ""; }} /></label>
        <span className="ml-auto text-xs text-[#5B6B5F]">Ctrl/Cmd + Enter to send · sent from hello@nurtche.com</span>
      </div>
    </div>
  );
}

function Compose({ onClose, onSent }: { onClose: () => void; onSent: () => void }) {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const at = useAttachments();
  const send = async () => {
    setBusy(true); setErr("");
    const r = await adminApi("mailbox_send", { to, subject, text, in_reply_to: null, attachments: at.files.map(({ filename, content }) => ({ filename, content })) });
    setBusy(false);
    if (r.ok) onSent(); else setErr(r.data.error ?? "Couldn't send.");
  };
  return (
    <Drawer title="New email" onClose={onClose}>
      <div className="grid gap-3">
        <label className="grid gap-1 text-sm font-semibold">To<input className={field} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label className="grid gap-1 text-sm font-semibold">Subject<input className={field} value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
        <label className="grid gap-1 text-sm font-semibold">Message<textarea className={field} rows={10} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <div className="grid gap-2">
          <label className="inline-flex w-fit cursor-pointer rounded-lg border border-[#D5DFD6] bg-white px-3 py-1.5 text-sm font-semibold">Attach files<input type="file" multiple className="hidden" onChange={(e) => { at.pick(e.target.files); e.target.value = ""; }} /></label>
          <Files at={at} />
          <p className="text-xs text-[#5B6B5F]">Up to 3 MB total.</p>
        </div>
        {(err || at.err) && <p role="alert" className="text-red-700">{err || at.err}</p>}
        <div className="flex gap-2"><Btn tone="main" disabled={busy} onClick={send}>{busy ? "Sending..." : "Send"}</Btn><Btn onClick={onClose}>Cancel</Btn></div>
      </div>
    </Drawer>
  );
}
