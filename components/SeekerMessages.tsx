"use client";

import { BlockButton } from "@/components/BlockButton";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";
import { loginHref } from "@/lib/redirect";
import { ReportButton } from "@/components/ReportButton";
import TranslateLine from "@/components/TranslateLine";
import TranslateSetting from "@/components/TranslateSetting";
import { useUnread, markRead } from "@/lib/useUnread";

// A seeker's chats, shown inside Settings.
type Row = { id: string; other: string; last: string | null; at: string | null };
type Msg = { id: string; sender_id: string; body: string; created_at: string };

export function MessageList() {
  const router = useRouter();
  const un = useUnread();
  const unreadIds = new Set(un.messages.map((n) => (n.link ?? "").split("/").pop() ?? ""));
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) return router.replace(loginHref());
      const { data: convs, error: err } = await supabase.from("conversations").select("id, customer_id, provider_id").eq("customer_id", user.id);
      if (err) { setError("We couldn't load your messages."); setLoading(false); return; }
      const list = convs ?? [];
      const ids = list.map((c) => c.id);
      const otherIds = list.map((c) => c.provider_id);
      const names = new Map<string, string>();
      if (otherIds.length) {
        const { data: prov } = await supabase.from("provider_profiles").select("id, display_name").in("id", otherIds);
        (prov ?? []).forEach((p) => names.set(p.id, p.display_name));
      }
      const lastBy = new Map<string, { body: string; created_at: string }>();
      if (ids.length) {
        const { data: msgs } = await supabase.from("messages").select("conversation_id, body, created_at").in("conversation_id", ids).order("created_at", { ascending: false }).limit(500);
        (msgs ?? []).forEach((m) => { if (!lastBy.has(m.conversation_id)) lastBy.set(m.conversation_id, m); });
      }
      const out: Row[] = list.map((c) => {
        const l = lastBy.get(c.id);
        return { id: c.id, other: names.get(c.provider_id) ?? "Caregiver", last: l?.body ?? null, at: l?.created_at ?? null };
      });
      out.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
      setRows(out);
      setLoading(false);
    })();
  }, [router]);

  return (
    <div className="rounded-2xl border border-[#E3E8D8] bg-white p-6 sm:p-9">
      <h1 className="text-2xl font-bold">Messages</h1>
      <p className="mt-1.5 text-[#5B6B5F]">Your chats with caregivers.</p>
      {!loading && !error && (() => {
        const mine = new Set(rows.map((r) => r.id));
        const other = un.messages.filter((n) => !mine.has((n.link ?? "").split("/").pop() ?? "")).length;
        return other > 0 ? (
          <Link href="/messages?as=caregiver" className="mt-4 block rounded-2xl border border-[#E0662F] bg-[#FFF8F0] p-4 font-semibold text-[#8A3B12]">
            You have {other} unread {other === 1 ? "message" : "messages"} from customers. Open your caregiver messages
          </Link>
        ) : null;
      })()}
      {loading && <p className="mt-6 text-[#5B6B5F]">Loading...</p>}
      {error && <p role="alert" className="mt-6 text-red-700">{error}</p>}
      {!loading && !error && rows.length === 0 && (
        <p className="mt-6 rounded-2xl border border-dashed border-[#D9DFCB] p-5 text-[#5B6B5F]">No messages yet. You can start a chat from a caregiver&apos;s card on <Link href="/providers" className="underline">Find care</Link>.</p>
      )}
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3">
        {rows.map((r) => (
          <Link key={r.id} href={`/settings/messages/${r.id}`} className={`block min-w-0 rounded-2xl border p-4 hover:bg-[#F8FAF8] ${unreadIds.has(r.id) ? "border-[#E0662F] bg-[#FFF8F0] ring-1 ring-[#E0662F]" : "border-[#E3E8D8]"}`}>
            <div className="flex items-center justify-between gap-3">
              <span className="text-lg font-bold">{r.other}{unreadIds.has(r.id) && <span className="ml-2 rounded-full bg-[#E0662F] px-2 py-0.5 align-middle text-xs font-bold text-white">NEW</span>}</span>
              {r.at && <span className="text-sm text-[#5B6B5F]">{new Date(r.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span>}
            </div>
            <p className="mt-1 truncate text-[#5B6B5F]">{r.last ?? "No messages yet"}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function MessageThread({ id }: { id: string }) {
  const router = useRouter();
  const un = useUnread();
  useEffect(() => { markRead(un.messages.filter((n) => (n.link ?? "").endsWith(id)).map((n) => n.id)); }, [un.messages, id]);
  const [uid, setUid] = useState("");
  const [other, setOther] = useState("");
  const [providerId, setProviderId] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const bottom = useRef<HTMLDivElement>(null);
  const add = (m: Msg) => setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) return router.replace(loginHref());
      setUid(user.id);
      const { data: conv } = await supabase.from("conversations").select("id, customer_id, provider_id").eq("id", id).maybeSingle();
      if (!conv) { setError("We couldn't find this conversation."); setLoading(false); return; }
      if (conv.customer_id !== user.id) return router.replace(`/messages/${id}`); // a caregiver's side of the chat
      setProviderId(conv.provider_id);
      const { data: p } = await supabase.from("provider_profiles").select("display_name").eq("id", conv.provider_id).maybeSingle();
      setOther(p?.display_name ?? "Caregiver");
      const { data: list } = await supabase.from("messages").select("id, sender_id, body, created_at").eq("conversation_id", id).order("created_at");
      setMsgs((list ?? []) as Msg[]);
      setLoading(false);
      channel = supabase
        .channel(`thread-${id}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (pl) => add(pl.new as Msg))
        .subscribe();
    })();
    return () => { if (channel) supabase.removeChannel(channel); };
  }, [id, router]);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true); setError("");
    const { data, error: err } = await supabase.from("messages").insert({ conversation_id: id, sender_id: uid, body }).select("id, sender_id, body, created_at").single();
    setBusy(false);
    if (err || !data) return setError(err?.message?.startsWith("blocked") ? "You can no longer message this person." : err?.message?.startsWith("contact:") ? err.message.slice(8).trim() : "Your message didn't send. Please try again.");
    add(data as Msg);
    setText("");
    callApi("/api/notifications/flush");
  }

  return (
    <div className="rounded-2xl border border-[#E3E8D8] bg-white p-6 sm:p-9">
      <Link href="/settings/messages" className="text-sm font-semibold text-[#107C65] underline">All messages</Link>
      <div className="mt-2 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{other || "Conversation"}</h1>
        {providerId && <Link href={`/book/${providerId}`} className="rounded-full bg-[#107C65] px-5 py-2 font-semibold text-white">Book</Link>}
      </div>
      <TranslateSetting />
      {providerId && <div className="mt-1 flex flex-wrap items-center gap-4"><ReportButton reportedId={providerId} name={other || "this caregiver"} conversationId={id} /><BlockButton blockedId={providerId} name={other || "this caregiver"} /></div>}
      {loading && <p className="mt-6 text-[#5B6B5F]">Loading...</p>}
      {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
      {!loading && !error && (
        <>
          <div className="mt-5 flex h-[50vh] flex-col gap-2 overflow-y-auto rounded-2xl border border-[#E3E8D8] bg-[#FBF8F2] p-4">
            {msgs.length === 0 && <p className="text-[#5B6B5F]">Say hello and ask about availability.</p>}
            {msgs.map((m) => {
              const mine = m.sender_id === uid;
              return (
                <div key={m.id} className={`max-w-[80%] rounded-2xl px-4 py-2 ${mine ? "self-end bg-[#107C65] text-white" : "self-start bg-white"}`}>
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  {!mine && <TranslateLine text={m.body} />}
                  <p className={`mt-1 text-[11px] ${mine ? "text-white/80" : "text-[#5B6B5F]"}`}>{new Date(m.created_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</p>
                </div>
              );
            })}
            <div ref={bottom} />
          </div>
          <form onSubmit={send} className="mt-3 flex gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Write a message" className="min-w-0 flex-1 rounded-full border border-[#D9DFCB] bg-white px-5 py-3" />
            <button disabled={busy || !text.trim()} className="rounded-full bg-[#107C65] px-6 py-3 font-semibold text-white disabled:opacity-60">Send</button>
          </form>
        </>
      )}
    </div>
  );
}
