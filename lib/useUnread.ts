"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type UnreadItem = { id: string; kind: string; link: string | null };

// Unread alerts for the signed-in person, split by where they belong, for the little number badges.
export function useUnread() {
  const [items, setItems] = useState<UnreadItem[]>([]);
  const [asCustomer, setAsCustomer] = useState<string[]>([]);
  const refresh = useCallback(async () => {
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) { setItems([]); setAsCustomer([]); return; }
    const { data } = await supabase.from("notifications").select("id, kind, link").eq("is_read", false).limit(200);
    const list = (data ?? []) as UnreadItem[];
    // Which of these chats are ones where I am the customer (the rest are my caregiver chats).
    const convIds = list.filter((n) => n.kind === "message").map((n) => (n.link ?? "").split("/").pop() ?? "").filter(Boolean);
    let mine: string[] = [];
    if (convIds.length) {
      const { data: cv } = await supabase.from("conversations").select("id").eq("customer_id", s.session.user.id).in("id", convIds);
      mine = (cv ?? []).map((c) => c.id as string);
    }
    setAsCustomer(mine);
    setItems(list);
  }, []);
  useEffect(() => {
    refresh();
    const t = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 30000);
    const vis = () => { if (document.visibilityState === "visible") refresh(); };
    const ping = () => refresh();
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("unread:refresh", ping);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); window.removeEventListener("unread:refresh", ping); };
  }, [refresh]);

  const messages = items.filter((n) => n.kind === "message");
  const isCustomerChat = (n: UnreadItem) => asCustomer.includes((n.link ?? "").split("/").pop() ?? "");
  const seekerMessages = messages.filter(isCustomerChat);
  const caregiverMessages = messages.filter((n) => !isCustomerChat(n));
  const requests = items.filter((n) => (n.link ?? "").includes("tab=requests"));
  const bookings = items.filter((n) => n.link === "/settings/bookings");
  return { items, messages, seekerMessages, caregiverMessages, requests, bookings, refresh };
}

// Mark alerts as read (after the person has opened the matching page) and tell every badge to update.
export async function markRead(ids: string[]) {
  if (!ids.length) return;
  await supabase.from("notifications").update({ is_read: true }).in("id", ids);
  window.dispatchEvent(new Event("unread:refresh"));
}

// "What was new when I walked in" memory, so cards can be highlighted until the person has seen them.
export function seenSet(area: string): Set<string> | null {
  try { const v = localStorage.getItem(`seen:${area}`); return v ? new Set(JSON.parse(v) as string[]) : null; } catch { return null; }
}
export function saveSeen(area: string, keys: string[]) {
  try { localStorage.setItem(`seen:${area}`, JSON.stringify(keys.slice(-500))); } catch { /* ignore */ }
}
