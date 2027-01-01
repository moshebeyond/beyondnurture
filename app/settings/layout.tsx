"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import SiteNav from "../SiteNav";
import { supabase } from "@/lib/supabase";
import { loginHref } from "@/lib/redirect";
import { useUnread } from "@/lib/useUnread";
import CountBadge from "@/components/CountBadge";
import { SettingsContext, type SettingsCtx } from "./ctx";

const ITEMS: [string, string, string][] = [
  ["/settings", "Account", "M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c0-4 4-6 8-6s8 2 8 6"],
  ["/settings/bookings", "My bookings", "M4 6a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM4 10h16M9 3v4M15 3v4"],
  ["/settings/messages", "Messages", "M4 5h16v11H9l-5 4V5z"],
  ["/settings/payment", "Payment", "M3 7a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM3 10h18"],
  ["/settings/security", "Security", "M7 11V8a5 5 0 0110 0v3M6 11h12a1 1 0 011 1v8a1 1 0 01-1 1H6a1 1 0 01-1-1v-8a1 1 0 011-1z"],
];
const Ico = ({ d }: { d: string }) => <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const item = "flex items-center gap-3 whitespace-nowrap rounded-[10px] px-3.5 py-3 text-base font-semibold";

function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [ctx, setCtx] = useState<SettingsCtx | null>(null);
  const un = useUnread();

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return router.replace(loginHref());
      const u = s.session.user;
      const { data: pp } = await supabase.from("provider_profiles").select("id").eq("id", u.id).maybeSingle();
      // Coming back from a Stripe page with a card to save: go to the payment page.
      if (window.location.pathname === "/settings" && new URLSearchParams(window.location.search).get("session_id")) {
        router.replace(`/settings/payment${window.location.search}`);
      }
      setCtx({ uid: u.id, email: u.email ?? "", isProv: !!pp });
    })();
  }, [router]);

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[230px_minmax(0,1fr)] md:gap-14">
          <aside className="min-w-0 md:sticky md:top-6 md:self-start">
            <p className="mb-3 hidden px-3.5 font-display text-3xl md:block">Settings</p>
            <nav aria-label="Settings" className="flex gap-1 overflow-x-auto md:grid">
              {ITEMS.map(([href, label, d]) => {
                const on = path === href || (href !== "/settings" && path.startsWith(href + "/"));
                return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`${item} ${on ? "bg-[#E3F1EA] font-bold text-[#0B4F40]" : "hover:bg-[#EEF3EE]"}`}><Ico d={d} />{label}<CountBadge n={href === "/settings/bookings" ? un.bookings.length : href === "/settings/messages" ? un.seekerMessages.length : 0} /></Link>;
              })}
            </nav>
          </aside>
          <div className="min-w-0 max-w-[640px]">
            {ctx ? <SettingsContext.Provider value={ctx}>{children}</SettingsContext.Provider> : <p className="text-[#5B6B5F]">Loading...</p>}
          </div>
        </div>
      </section>
    </main>
  );
}

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<main className="flex-1 bg-[#FBF8F2]" />}><Frame>{children}</Frame></Suspense>;
}
