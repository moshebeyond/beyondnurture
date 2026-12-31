"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { loginHref } from "@/lib/redirect";
import { adminApi, useToast } from "./ui";
import { Caregivers, Customers } from "./People";
import { Agencies } from "./Agencies";
import { Approvals, Bookings, Conversations, InboxTab, Reports, Reviews, Stickers } from "./Ops";
import { Mailbox } from "./Mailbox";
import { Traffic } from "./Traffic";
import { Affiliates, AdminsTab, AuditTab, Overview, SettingsTab, ToolsTab } from "./System";

const TABS: { id: string; label: string; group: string; d: string }[] = [
  { id: "overview", label: "Overview", group: "Dashboard", d: "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9z" },
  { id: "traffic", label: "Traffic", group: "Dashboard", d: "M3 17l6-6 4 4 8-8M15 7h6v6" },
  { id: "caregivers", label: "Caregivers", group: "People", d: "M12 12a4 4 0 100-8 4 4 0 000 8zm-8 9a8 8 0 0116 0" },
  { id: "agencies", label: "Agencies", group: "People", d: "M3 21V8l9-5 9 5v13M9 21v-6h6v6M8 10h.01M12 10h.01M16 10h.01" },
  { id: "approvals", label: "Approvals", group: "People", d: "M5 12l5 5L20 7" },
  { id: "customers", label: "Customers", group: "People", d: "M17 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2m18 0v-2a4 4 0 00-3-3.9M9 10a4 4 0 100-8 4 4 0 000 8z" },
  { id: "bookings", label: "Bookings & payments", group: "Marketplace", d: "M5 4h14v16H5zM9 9h6M9 13h6" },
  { id: "reviews", label: "Reviews", group: "Marketplace", d: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z" },
  { id: "conversations", label: "Conversations", group: "Marketplace", d: "M4 5h16v11H9l-5 4V5z" },
  { id: "affiliates", label: "Affiliates", group: "Growth", d: "M10 14a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1M14 10a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1" },
  { id: "stickers", label: "Sticker orders", group: "Growth", d: "M4 4h16v12l-4 4H4z" },
  { id: "reports", label: "Reports", group: "Growth", d: "M5 21V4m0 0h11l-2 4 2 4H5" },
  { id: "mailbox", label: "Email", group: "Growth", d: "M3 6h18v12H3zM3 7l9 7 9-7" },
  { id: "inbox", label: "Contact form & waitlist", group: "Growth", d: "M3 6h18v12H3zM3 7l9 7 9-7" },
  { id: "settings", label: "Platform settings", group: "System", d: "M12 8a4 4 0 100 8 4 4 0 000-8zm0-5v3m0 12v3M3 12h3m12 0h3" },
  { id: "admins", label: "Admins", group: "System", d: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" },
  { id: "audit", label: "Audit log", group: "System", d: "M6 3h9l4 4v14H6zM9 12h7M9 16h7" },
  { id: "tools", label: "Data tools", group: "System", d: "M4 7h16M9 7V4h6v3m-8 0l1 13h8l1-13" },
];

export default function Admin() {
  const router = useRouter();
  const [state, setState] = useState<"loading" | "denied" | "ok">("loading");
  const [email, setEmail] = useState("");
  const [tab, setTab] = useState("overview");
  const [hide, setHide] = useState(false);
  const [menu, setMenu] = useState(false);
  const [badges, setBadges] = useState<{ mailbox: number; reports: number }>({ mailbox: 0, reports: 0 });
  const refreshBadges = useCallback(async () => {
    const r = await adminApi<{ mailbox: number; reports: number }>("badges");
    if (r.ok) setBadges({ mailbox: r.data.mailbox ?? 0, reports: r.data.reports ?? 0 });
  }, []);
  const { toast, el } = useToast();

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return router.replace(loginHref());
      const r = await adminApi<{ email?: string }>("whoami");
      if (!r.ok) return setState("denied");
      setEmail(r.data.email ?? "");
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t && TABS.some((x) => x.id === t)) setTab(t);
      setState("ok");
      refreshBadges();
    })();
  }, [router, refreshBadges]);

  useEffect(() => { if (state === "ok") void (async () => { await refreshBadges(); })(); }, [tab, state, refreshBadges]);

  const go = (t: string) => { setTab(t); setMenu(false); window.history.replaceState(null, "", `/admin?tab=${t}`); window.scrollTo(0, 0); };

  if (state === "loading") return <main className="flex-1 bg-[#EEF3EE] p-10 text-[#5B6B5F]">Loading...</main>;
  if (state === "denied")
    return (
      <main className="flex flex-1 items-center justify-center bg-[#EEF3EE] p-10">
        <div className="max-w-md rounded-2xl bg-white p-8 text-center">
          <h1 className="font-display text-3xl">Admins only</h1>
          <p className="mt-2 text-[#5B6B5F]">This account doesn&apos;t have access to the admin portal.</p>
          <Link href="/" className="mt-4 inline-block rounded-full bg-[#107C65] px-6 py-2.5 font-semibold text-white">Back to the site</Link>
        </div>
      </main>
    );

  const props = { hide, toast, go };
  const groups = Array.from(new Set(TABS.map((t) => t.group)));
  const current = TABS.find((t) => t.id === tab);
  return (
    <main className="flex-1 bg-[#EEF3EE] text-[#26332B]">
      <div className="sticky top-0 z-40 bg-[#14201B] text-white">
        <div className="flex h-14 items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-3">
            <button className="rounded-lg bg-white/10 px-3 py-1.5 lg:hidden" onClick={() => setMenu(!menu)} aria-label="Menu">☰</button>
            <span className="font-display text-2xl">Nurtche</span>
            <span className="rounded-full bg-[#E0662F] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider">Admin</span>
            <span className="hidden text-sm text-white/60 sm:inline">/ {current?.label}</span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} /><span className="hidden sm:inline">Hide sample data</span></label>
            <span className="hidden text-white/60 md:inline">{email}</span>
            <Link href="/" className="font-semibold underline decoration-white/40 underline-offset-4">View site</Link>
          </div>
        </div>
      </div>
      <div className="lg:grid lg:grid-cols-[250px_1fr]">
        <aside className={`${menu ? "block" : "hidden"} border-r border-[#D5DFD6] bg-white p-4 lg:sticky lg:top-14 lg:block lg:h-[calc(100vh-56px)] lg:overflow-y-auto`}>
          {groups.map((g) => (
            <div key={g} className="mb-4">
              <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-widest text-[#7A887E]">{g}</p>
              {TABS.filter((t) => t.group === g).map((t) => (
                <button key={t.id} onClick={() => go(t.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left font-semibold ${tab === t.id ? "bg-[#0B4F40] text-white" : "hover:bg-[#EEF3EE]"}`}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={t.d} /></svg><span className="flex-1">{t.label}</span>{(t.id === "mailbox" ? badges.mailbox : t.id === "reports" ? badges.reports : 0) > 0 && <span className="rounded-full bg-[#E0662F] px-2 py-0.5 text-xs font-bold text-white">{t.id === "mailbox" ? badges.mailbox : badges.reports}</span>}
                </button>
              ))}
            </div>
          ))}
        </aside>
        <section className="min-w-0 p-5 sm:p-8">
          {tab === "overview" && <Overview {...props} />}
          {tab === "traffic" && <Traffic />}
          {tab === "caregivers" && <Caregivers {...props} />}
          {tab === "agencies" && <Agencies toast={toast} />}
          {tab === "customers" && <Customers {...props} />}
          {tab === "approvals" && <Approvals toast={toast} />}
          {tab === "bookings" && <Bookings {...props} />}
          {tab === "reviews" && <Reviews {...props} />}
          {tab === "conversations" && <Conversations {...props} />}
          {tab === "affiliates" && <Affiliates {...props} />}
          {tab === "stickers" && <Stickers {...props} />}
          {tab === "mailbox" && <Mailbox {...props} refreshBadges={refreshBadges} />}
          {tab === "reports" && <Reports toast={toast} refreshBadges={refreshBadges} />}
          {tab === "inbox" && <InboxTab {...props} />}
          {tab === "settings" && <SettingsTab {...props} />}
          {tab === "admins" && <AdminsTab {...props} />}
          {tab === "audit" && <AuditTab />}
          {tab === "tools" && <ToolsTab {...props} />}
        </section>
      </div>
      {el}
    </main>
  );
}
