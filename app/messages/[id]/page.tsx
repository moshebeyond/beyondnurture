"use client";

import { BlockButton } from "@/components/BlockButton";
import { ReportButton } from "@/components/ReportButton";
import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../../SiteNav";
import CaregiverShell from "@/components/CaregiverShell";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";
import { PrivateOfferButton } from "@/components/PrivateOfferButton";
import type { Service } from "@/lib/supabase";
import { loginHref } from "@/lib/redirect";
import TranslateLine from "@/components/TranslateLine";
import TranslateSetting from "@/components/TranslateSetting";
import { useUnread, markRead } from "@/lib/useUnread";

type Msg = { id: string; sender_id: string; body: string; created_at: string };

function Thread() {
  const { id } = useParams<{ id: string }>();
  const un = useUnread();
  useEffect(() => { markRead(un.messages.filter((n) => (n.link ?? "").endsWith(id)).map((n) => n.id)); }, [un.messages, id]);
  const router = useRouter();
  const [uid, setUid] = useState("");
  const [other, setOther] = useState("");
  const [otherId, setOtherId] = useState("");
  const [providerId, setProviderId] = useState("");
  const [isCustomer, setIsCustomer] = useState(false);
  const [myListings, setMyListings] = useState<{ id: string; service: Service; hourly_rate: number }[]>([]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const bottom = useRef<HTMLDivElement>(null);

  function add(m: Msg) {
    setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
  }

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) return router.replace(loginHref());
      setUid(user.id);
      const { data: conv } = await supabase.from("conversations").select("id, customer_id, provider_id").eq("id", id).maybeSingle();
      if (!conv) {
        setError("We couldn't find this conversation.");
        setLoading(false);
        return;
      }
      const mineIsCustomer = conv.customer_id === user.id;
      if (mineIsCustomer) return router.replace(`/settings/messages/${id}`);
      setIsCustomer(mineIsCustomer);
      setProviderId(conv.provider_id);
      const otherId = mineIsCustomer ? conv.provider_id : conv.customer_id;
      setOtherId(otherId);
      if (mineIsCustomer) {
        const { data } = await supabase.from("provider_profiles").select("display_name").eq("id", otherId).maybeSingle();
        setOther(data?.display_name ?? "Caregiver");
      } else {
        const { data } = await supabase.from("profiles").select("full_name").eq("id", otherId).maybeSingle();
        setOther(data?.full_name ?? "Customer");
        const { data: ls } = await supabase.from("provider_listings").select("id, service, hourly_rate").eq("provider_id", user.id);
        setMyListings((ls ?? []) as { id: string; service: Service; hourly_rate: number }[]);
      }
      const { data: list } = await supabase
        .from("messages")
        .select("id, sender_id, body, created_at")
        .eq("conversation_id", id)
        .order("created_at");
      setMsgs((list ?? []) as Msg[]);
      setLoading(false);
      channel = supabase
        .channel(`thread-${id}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (p) => add(p.new as Msg))
        .subscribe();
    })();
    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [id, router]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    setError("");
    const { data, error: err } = await supabase
      .from("messages")
      .insert({ conversation_id: id, sender_id: uid, body })
      .select("id, sender_id, body, created_at")
      .single();
    setBusy(false);
    if (err || !data) return setError(err?.message?.startsWith("contact:") ? err.message.slice(8).trim() : "Your message didn't send. Please try again.");
    add(data as Msg);
    setText("");
    callApi("/api/notifications/flush");
  }

  const cg = !loading && !isCustomer;
  const content = (
    <section className={cg ? "max-w-2xl" : "mx-auto max-w-2xl px-6 py-8"}>
        <Link href={isCustomer ? "/messages" : "/messages?as=caregiver"} className="text-sm font-semibold text-[#107C65] underline">{isCustomer ? "All messages" : "All customer messages"}</Link>
        <div className="mt-2 flex items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold">{other || "Conversation"}</h1>
          {isCustomer && providerId && (
            <Link href={`/book/${providerId}`} className="rounded-full bg-[#107C65] px-5 py-2 font-semibold text-white">Book</Link>
          )}
        </div>
        <TranslateSetting />
        {cg && myListings.length > 0 && otherId && <div className="mt-3"><PrivateOfferButton customerId={otherId} customerName={other || "this customer"} listings={myListings} /></div>}
        {otherId && <div className="mt-1 flex flex-wrap items-center gap-4"><ReportButton reportedId={otherId} name={other || "this person"} conversationId={id} /><BlockButton blockedId={otherId} name={other || "this person"} /></div>}
        {loading && <p className="mt-6 text-[#5B6B5F]">Loading...</p>}
        {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
        {!loading && (
          <>
            <div className="mt-5 flex h-[55vh] flex-col gap-2 overflow-y-auto rounded-2xl border border-[#D9DFCB] bg-white p-4">
              {msgs.length === 0 && <p className="text-[#5B6B5F]">Say hello and ask about availability.</p>}
              {msgs.map((m) => {
                const mine = m.sender_id === uid;
                return (
                  <div key={m.id} className={`max-w-[80%] rounded-2xl px-4 py-2 ${mine ? "self-end bg-[#107C65] text-white" : "self-start bg-[#FBF8F2]"}`}>
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    {!mine && <TranslateLine text={m.body} />}
                    <p className={`mt-1 text-[11px] ${mine ? "text-white/80" : "text-[#5B6B5F]"}`}>
                      {new Date(m.created_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}
                    </p>
                  </div>
                );
              })}
              <div ref={bottom} />
            </div>
            <form onSubmit={send} className="mt-3 flex gap-2">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={2000}
                placeholder="Write a message"
                className="min-w-0 flex-1 rounded-full border border-[#D9DFCB] bg-white px-5 py-3"
              />
              <button disabled={busy || !text.trim()} className="rounded-full bg-[#107C65] px-6 py-3 font-semibold text-white disabled:opacity-60">Send</button>
            </form>
          </>
        )}
    </section>
  );
  if (cg) return <CaregiverShell active="messages">{content}</CaregiverShell>;
  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      {!loading && <SiteNav />}
      {content}
    </main>
  );
}

export default function ThreadPage() {
  return (
    <Suspense fallback={null}>
      <Thread />
    </Suspense>
  );
}
