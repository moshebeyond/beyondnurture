"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase } from "@/lib/supabase";

type Row = { id: string; other: string; last: string | null; at: string | null };

export default function Messages() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) return router.replace("/login");
      const { data: convs, error: err } = await supabase
        .from("conversations")
        .select("id, customer_id, provider_id");
      if (err) {
        setError("We couldn't load your messages.");
        setLoading(false);
        return;
      }
      const list = convs ?? [];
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

  return (
    <main className="min-h-screen bg-[#E9F6EE] text-[#10331F]">
      <SiteNav />
      <section className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-4xl font-extrabold">Messages</h1>
        {loading && <p className="mt-6 text-[#4F6B58]">Loading...</p>}
        {error && <p role="alert" className="mt-6 text-red-700">{error}</p>}
        {!loading && !error && rows.length === 0 && (
          <p className="mt-6 rounded-2xl border border-dashed border-[#CDE8D7] p-6 text-[#4F6B58]">
            No messages yet. Customers can start a chat from a caregiver&apos;s card on the <Link href="/providers" className="underline">Find care</Link> page.
          </p>
        )}
        <div className="mt-6 grid gap-3">
          {rows.map((r) => (
            <Link key={r.id} href={`/messages/${r.id}`} className="rounded-2xl border border-[#CDE8D7] bg-white p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-lg font-bold">{r.other}</span>
                {r.at && <span className="text-sm text-[#4F6B58]">{new Date(r.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span>}
              </div>
              <p className="mt-1 truncate text-[#4F6B58]">{r.last ?? "No messages yet"}</p>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
