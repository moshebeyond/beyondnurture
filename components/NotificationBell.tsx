"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";

type N = { id: string; title: string; body: string | null; link: string | null; is_read: boolean; created_at: string };

function ago(iso: string) {
  const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  return `${Math.round(h / 24)} d ago`;
}

// Bell with a count of new alerts (booking requests, confirmations, messages, payments). Also nudges the server to send waiting alert emails.
export default function NotificationBell({ dark = false }: { dark?: boolean }) {
  const router = useRouter();
  const [uid, setUid] = useState("");
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<N[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const ticks = useRef(0);

  const refresh = useCallback(async () => {
    const { count: c } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false);
    setCount(c ?? 0);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUid(data.session?.user.id ?? ""));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setUid(s?.user.id ?? ""));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!uid) return;
    refresh();
    callApi("/api/notifications/flush");
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      refresh();
      if (++ticks.current % 3 === 0) callApi("/api/notifications/flush");
    }, 45000);
    const vis = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [uid, refresh]);

  useEffect(() => {
    if (!open) return;
    const down = (e: Event) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key); };
  }, [open]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      const { data } = await supabase.from("notifications").select("id, title, body, link, is_read, created_at").order("created_at", { ascending: false }).limit(15);
      setItems((data ?? []) as N[]);
      refresh();
    }
  }
  async function go(n: N) {
    setOpen(false);
    if (!n.is_read) { await supabase.from("notifications").update({ is_read: true }).eq("id", n.id); refresh(); }
    if (n.link) router.push(n.link);
  }
  async function readAll() {
    await supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
    setItems((l) => l.map((x) => ({ ...x, is_read: true })));
    setCount(0);
  }

  if (!uid) return null;
  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={toggle} aria-label={count ? `Alerts, ${count} new` : "Alerts"} aria-expanded={open} className={`relative flex h-10 w-10 items-center justify-center rounded-full ${dark ? "bg-white/10 hover:bg-white/20" : "bg-[#E3F1EA] hover:bg-[#D3EADF]"}`}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 1112 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z" /><path d="M10 20a2 2 0 004 0" /></svg>
        {count > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E0662F] px-1 text-xs font-bold text-white">{count > 9 ? "9+" : count}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-40 w-80 max-w-[88vw] overflow-hidden rounded-2xl bg-white text-[15px] text-[#26332B] shadow-xl ring-1 ring-black/10">
          <div className="flex items-center justify-between border-b border-[#EEF0E6] px-4 py-3">
            <p className="font-bold">Alerts</p>
            {count > 0 && <button type="button" onClick={readAll} className="text-sm font-semibold text-[#107C65] underline">Mark all read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && <p className="px-4 py-6 text-center text-[#5B6B5F]">No alerts yet.</p>}
            {items.map((n) => (
              <button key={n.id} type="button" onClick={() => go(n)} className={`block w-full border-b border-[#EEF0E6] px-4 py-3 text-left hover:bg-[#EEF3EE] ${n.is_read ? "" : "bg-[#F3FAF6]"}`}>
                <span className="flex items-start justify-between gap-2"><span className={n.is_read ? "font-semibold" : "font-extrabold"}>{n.title}</span><span className="shrink-0 text-xs text-[#5B6B5F]">{ago(n.created_at)}</span></span>
                {n.body && <span className="mt-0.5 line-clamp-2 block text-sm text-[#5B6B5F]">{n.body}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
