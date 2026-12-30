"use client";

import { useCallback, useEffect, useState } from "react";
import { useDismiss } from "@/lib/useDismiss";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { cgCache } from "@/lib/cgCache";
import NotificationBell from "@/components/NotificationBell";

const NAV: [string, string, string][] = [
  ["overview", "Overview", "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9z"],
  ["requests", "Requests", "M4 5h16v12H8l-4 4V5z"],
  ["listings", "My listings", "M4 6h16M4 12h16M4 18h10"],
  ["settings", "Settings", "M12 8a4 4 0 100 8 4 4 0 000-8zm0-5v3m0 12v3M3 12h3m12 0h3"],
];

// Caregiver-side page frame (green header and sidebar) for pages outside the dashboard, like Messages.
export default function CaregiverShell({ active, children }: { active: string; children: React.ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<{ name: string; photo: string | null } | null>(cgCache.me);
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  useDismiss(menu, closeMenu);
  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return;
      const { data } = await supabase.from("provider_profiles").select("display_name, photo_url").eq("id", s.session.user.id).maybeSingle();
      if (data) { cgCache.me = { name: data.display_name, photo: data.photo_url }; setMe(cgCache.me); }
    })();
  }, []);
  const icon = (d: string) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
  return (
    <main className="flex-1 bg-[#EEF3EE] text-[#26332B]">
      <div className="bg-[#0B4F40] text-white print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-5">
          <Link href="/dashboard?view=caregiver" className="font-display flex min-w-0 items-center gap-2 text-lg sm:text-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" className="h-8 w-8 shrink-0 rounded-lg bg-white p-0.5" />
            <span className="truncate">Nurtche <span className="text-[#FFB347]">Caregivers</span></span>
          </Link>
          <div className="flex items-center gap-2"><NotificationBell dark={true} />
            <div className="relative" data-profile-menu>
            <button onClick={() => setMenu((m) => !m)} aria-label="Profile menu" aria-expanded={menu} className="flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-sm font-semibold hover:bg-white/20">
              {me?.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={me.photo} alt="" className="h-9 w-9 rounded-full object-cover" />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E0662F] text-lg">{(me?.name ?? "?").charAt(0).toUpperCase()}</span>
              )}
              <span className="hidden sm:inline">{(me?.name ?? "").split(" ")[0]}</span> <span aria-hidden="true">▾</span>
            </button>
            {menu && (
              <div className="absolute right-0 top-12 z-20 w-56 overflow-hidden rounded-2xl bg-[#0B4F40] text-white shadow-xl ring-1 ring-white/20" onClick={() => setMenu(false)}>
                  <p className="px-4 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-[#FFB347]">Caregiver account</p>
                <Link href="/dashboard/profile" className="block px-4 py-3 font-semibold hover:bg-white/10">Profile</Link>
                <Link href="/dashboard?view=caregiver&tab=settings" className="block px-4 py-3 font-semibold hover:bg-white/10">Settings</Link>
                <Link href="/dashboard/affiliate" className="block px-4 py-3 font-semibold hover:bg-white/10">Referrals</Link>
                <a href="/" className="block border-t border-white/15 text-[#FFB347] px-4 py-3 font-semibold hover:bg-white/10">Switch to booking care</a>
                <button onClick={async () => { await supabase.auth.signOut({ scope: "local" }); router.push("/"); }} className="block w-full px-4 py-3 text-left font-semibold text-[#FFB9A0] hover:bg-white/10">Log out</button>
              </div>
            )}
          </div>
          </div>
        </div>
      </div>
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[220px_minmax(0,1fr)] md:gap-8 print:block">
          <aside className="min-w-0 md:sticky md:top-6 md:self-start print:hidden">
            <nav className="flex gap-2 overflow-x-auto md:grid md:gap-1">
              {NAV.map(([k, label, d]) => (
                <Link key={k} href={`/dashboard?view=caregiver&tab=${k}`} className={`flex items-center gap-3 whitespace-nowrap rounded-xl px-4 py-3 font-semibold ${active === k ? "bg-[#0B4F40] text-white" : "text-[#26332B] hover:bg-white"}`}>{icon(d)}{label}</Link>
              ))}
              <Link href="/messages?as=caregiver" className={`flex items-center gap-3 whitespace-nowrap rounded-xl px-4 py-3 font-semibold ${active === "messages" ? "bg-[#0B4F40] text-white" : "hover:bg-white"}`}>{icon("M4 5h16v11H9l-5 4V5z")}Messages</Link>
            </nav>
          </aside>
          <div className="min-w-0">{children}</div>
        </div>
      </section>
    </main>
  );
}
