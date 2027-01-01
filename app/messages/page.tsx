"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import CaregiverShell from "@/components/CaregiverShell";
import { supabase } from "@/lib/supabase";
import { loginHref } from "@/lib/redirect";
import { useUnread, markRead } from "@/lib/useUnread";

type Row = { id: string; other: string; last: string | null; at: string | null };

export default function Messages() {
  const router = useRouter();
  const un = useUnread();
  const unreadIds = new Set(un.caregiverMessages.map((n) => (n.link ?? "").split("/").pop() ?? ""));
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [asCaregiver, setAsCaregiver] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setAsCaregiver(new URLSearchParams(window.location.search).get("as") === "caregiver");
    setReady(true);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) return router.replace(loginHref());
      const { data: convs, error: err } = await supabase
        .from("conversations")
        .select("id, customer_id, provider_id");
      if (err) {
        setError("We couldn't load your messages.");
        setLoading(false);
        return;
      }
      const cg = new URLSearchParams(window.location.search).get("as") === "caregiver";
      if (!cg) return router.replace("/settings/messages");
      setAsCaregiver(cg);
      // Messages from people you are booking stay here; messages from your customers live in the caregiver dashboard.
      const list = (convs ?? []).filter((c) => (cg ? c.provider_id === user.id : c.customer_id === user.id));
      const ids = list.map((c) => c.id);
      const otherIds = list.map((c) => (c.customer_id === user.id ? c.provider_id : c.customer_id));
      const names = new Map<string, string>();
      if (otherIds.length) {
        const { data: prov } = await supabase.from("provider_profiles").select("id, display_name").in("id", otherIds);
        (prov ?? []).forEach((p) => names.set(p.id, p.display_name));
        const { data: prof } = await supabase.from("profiles").select("id, full_name").in("id", otherIds);
        (prof ?? []).forEach((p) => { if (!names.has(p.id)) names.set(p.id, p.full_name); });
      }
      const lastBy = new Map<string, { body: string; created_at: string }>();
      if (ids.length) {
        const { data: msgs } = await supabase
          .from("messages")
          .select("conversation_id, body, created_at")
          .in("conversation_id", ids)
          .order("created_at", { ascending: false })
          .limit(500);
        (msgs ?? []).forEach((m) => { if (!lastBy.has(m.conversation_id)) lastBy.set(m.conversation_id, m); });
      }
      const out: Row[] = list.map((c) => {
        const otherId = c.customer_id === user.id ? c.provider_id : c.customer_id;
        const l = lastBy.get(c.id);
        return { id: c.id, other: names.get(otherId) ?? "Member", last: l?.body ?? null, at: l?.created_at ?? null };
      });
      out.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
      setRows(out);
      setLoading(false);
    })();
  }, [router]);

  const content = (
    <section className={asCaregiver ? "" : "mx-auto max-w-3xl px-6 py-10"}>
        <h1 className={asCaregiver ? "font-display text-4xl" : "text-4xl font-extrabold"}>{asCaregiver ? "Customer messages" : "Messages"}</h1>
        {loading && <p className="mt-6 text-[#5B6B5F]">Loading...</p>}
        {error && <p role="alert" className="mt-6 text-red-700">{error}</p>}
        {!loading && !error && rows.length === 0 && (
          <p className="mt-6 rounded-2xl border border-dashed border-[#D9DFCB] p-6 text-[#5B6B5F]">
            {asCaregiver ? "No messages from customers yet." : <>No messages yet. You can start a chat from a caregiver&apos;s card on the <Link href="/providers" className="underline">Find care</Link> page.</>}
          </p>
        )}
        <div className="mt-6 grid gap-3">
          {rows.map((r) => (
            <Link key={r.id} href={`/messages/${r.id}`} className={`min-w-0 rounded-2xl border p-4 sm:p-5 ${unreadIds.has(r.id) ? "border-[#E0662F] bg-[#FFF8F0] ring-1 ring-[#E0662F]" : "border-[#D9DFCB] bg-white"}`}>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                <span className="min-w-0 truncate text-lg font-bold">{r.other}{unreadIds.has(r.id) && <span className="ml-2 rounded-full bg-[#E0662F] px-2 py-0.5 align-middle text-xs font-bold text-white">NEW</span>}</span>
                {r.at && <span className="shrink-0 text-sm text-[#5B6B5F]">{new Date(r.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span>}
              </div>
              <p className="mt-1 truncate text-[#5B6B5F]">{r.last ?? "No messages yet"}</p>
            </Link>
          ))}
        </div>
    </section>
  );
  if (!ready) return <main className="flex-1 bg-[#EEF3EE]" />;
  if (asCaregiver) return <CaregiverShell active="messages">{content}</CaregiverShell>;
  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      {content}
    </main>
  );
}
