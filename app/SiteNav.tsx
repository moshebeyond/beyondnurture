"use client";

import { useCallback, useEffect, useState } from "react";
import { useDismiss } from "@/lib/useDismiss";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useUnread } from "@/lib/useUnread";
import CountBadge from "@/components/CountBadge";
import { safeNext } from "@/lib/redirect";
import { callApi } from "@/lib/api";
import NotificationBell from "@/components/NotificationBell";

const serif = { fontFamily: "var(--font-display), serif" };

export default function SiteNav({ variant }: { variant?: "band" | "caregiver" }) {
  const router = useRouter();
  const [loggedIn, setLoggedIn] = useState(false);
  const [me, setMe] = useState<{ name: string; photo: string | null; giver: boolean } | null>(null);
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  useDismiss(menu, closeMenu);
  const [isAdmin, setIsAdmin] = useState(false);
  const [newReq, setNewReq] = useState(0);
  const un = useUnread();
  const [nextQ, setNextQ] = useState("");
  const [here, setHere] = useState({ path: "", view: "" });
  useEffect(() => {
    const n = safeNext(window.location.pathname + window.location.search);
    setNextQ(n ? `?next=${encodeURIComponent(n)}` : "");
    setHere({ path: window.location.pathname, view: new URLSearchParams(window.location.search).get("view") ?? "" });
  }, []);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setLoggedIn(!!data.session);
      const u = data.session?.user;
      if (u) {
        callApi("/api/admin", { action: "whoami" }).then((r) => setIsAdmin(r.ok));
        (async () => {
          const { data: p } = await supabase.from("profiles").select("full_name").eq("id", u.id).maybeSingle();
          const { data: g } = await supabase.from("provider_profiles").select("photo_url").eq("id", u.id).maybeSingle();
          setMe({ name: p?.full_name ?? "Me", photo: g?.photo_url ?? null, giver: !!g });
          if (g) {
            const { count } = await supabase.from("bookings").select("id", { count: "exact", head: true }).eq("provider_id", u.id).eq("status", "requested").gt("starts_at", new Date().toISOString());
            setNewReq(count ?? 0);
          }
        })();
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setLoggedIn(!!session);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function signOut() {
    await supabase.auth.signOut({ scope: "local" });
    router.push("/");
  }

  const dark = variant === "caregiver";
  const text = dark ? "text-white" : "text-[#107C65]";
  const button = "text-white shadow-[0_4px_10px_-4px_rgba(120,50,20,.6)]";
  const goldBg = { background: "#E0662F" };

  const isOn = (href: string) => {
    const [path, q] = href.split("?");
    if (path === "/dashboard") return here.path === "/dashboard" && (q ? here.view === "caregiver" : here.view !== "caregiver");
    if (path === "/providers") return here.path === "/providers" || here.path.startsWith("/book/");
    return here.path === path || here.path.startsWith(path + "/");
  };
  const linkCls = (href: string) =>
    `whitespace-nowrap rounded-full px-3 py-1.5 transition ${
      isOn(href)
        ? dark ? "bg-white/20 font-semibold text-white" : "bg-[#E3F1EA] font-semibold text-[#0B5F4D]"
        : dark ? "hover:bg-white/15" : "hover:bg-[#E3F1EA]"
    }`;
  const lk = (href: string, label: string, n = 0) => (
    <Link href={href} className={linkCls(href)} aria-current={isOn(href) ? "page" : undefined}>{label}<CountBadge n={n} /></Link>
  );
  const links = loggedIn ? (
    <>
      {lk("/providers", "Find care")}
      {lk("/settings/bookings", "My bookings", un.bookings.length)}
      {lk("/settings/messages", "Messages", un.seekerMessages.length)}
      {lk("/get-the-app", "Get the app")}
    </>
  ) : (
    <>
      {lk("/providers", "Find care")}
      {lk("/become-caregiver", "Become a caregiver")}
      {lk("/get-the-app", "Get the app")}
    </>
  );

  return (
    <div className={dark ? "bg-[#0B4F40]" : "bg-white shadow-[0_2px_12px_-8px_rgba(18,65,63,.4)]"}>
      <nav className={`mx-auto flex h-[68px] w-full max-w-6xl items-center justify-between gap-3 px-4 sm:h-[84px] sm:px-16 ${text}`}>
        <Link
          href="/"
          className={`flex items-center gap-2 whitespace-nowrap text-[19px] font-medium sm:gap-2.5 sm:text-[28px] ${dark ? "text-white" : "text-[#107C65]"}`}
          style={serif}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={40} height={40} className={`h-8 w-8 sm:h-10 sm:w-10 ${dark ? "rounded-lg bg-white p-0.5" : ""}`} />
          Nurtche
          {dark && <span className="ml-1 hidden rounded-full bg-[#F2A641] px-3 py-1 font-sans text-[12px] font-semibold uppercase tracking-wider text-[#412402] sm:inline">Caregiver mode</span>}
        </Link>
        <div className="flex items-center gap-4 text-[15px] font-medium sm:gap-7">
          <div className="hidden items-center gap-2 lg:flex">{links}</div>
          {loggedIn ? (
            <div className="flex items-center gap-2"><NotificationBell dark={dark} />
            <div className="relative" data-profile-menu>
              <button onClick={() => setMenu((m) => !m)} aria-label="Profile menu" aria-expanded={menu} className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-3 font-semibold ${dark ? "bg-white/10 hover:bg-white/20" : "bg-[#E3F1EA] hover:bg-[#D3EADF]"}`}>
                {me?.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={me.photo} alt="" className="h-9 w-9 rounded-full object-cover" />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E0662F] text-lg text-white">{(me?.name ?? "?").charAt(0).toUpperCase()}</span>
                )}
                <span className="hidden sm:inline">{(me?.name ?? "").split(" ")[0]}</span> <span aria-hidden="true">▾</span>
              </button>
              {menu && (
                <div className="absolute right-0 top-12 z-30 w-56 overflow-hidden rounded-2xl bg-white text-[15px] text-[#26332B] shadow-xl ring-1 ring-black/10" onClick={() => setMenu(false)}>
                  <Link href="/settings" className="block px-4 py-3 font-semibold hover:bg-[#EEF3EE]">Settings</Link>
                  <Link href="/settings/bookings" className="block px-4 py-3 font-semibold hover:bg-[#EEF3EE]">My bookings</Link>
                  {me?.giver ? <a href="/dashboard?view=caregiver" className="block border-t border-[#EEF0E6] px-4 py-3 font-semibold hover:bg-[#EEF3EE]">Caregiver dashboard</a> : <a href="/become-caregiver" className="block border-t border-[#EEF0E6] px-4 py-3 font-semibold hover:bg-[#EEF3EE]">Become a caregiver</a>}
                  {isAdmin && <Link href="/admin" className="block border-t border-[#EEF0E6] px-4 py-3 font-semibold text-[#0B4F40] hover:bg-[#EEF3EE]">Admin portal</Link>}
                  <button onClick={signOut} className="block w-full px-4 py-3 text-left font-semibold text-[#B4421A] hover:bg-[#EEF3EE]">Log out</button>
                </div>
              )}
            </div>
            </div>
          ) : (
            <>
              <Link href={`/login${nextQ}`} className={linkCls("/login")}>Log in</Link>
              <Link
                href={`/signup${nextQ}`}
                className={`whitespace-nowrap rounded-lg px-4 py-2 font-semibold sm:px-5 sm:py-2.5 ${button}`}
                style={goldBg}
              >
                Sign up
              </Link>
            </>
          )}
        </div>
      </nav>
      {/* Phones and tablets: the links sit in a scrollable row under the logo */}
      <div className={`flex gap-2 overflow-x-auto whitespace-nowrap border-t ${dark ? "border-white/15" : "border-[#EAF4EE]"} px-4 py-2 text-[14px] font-medium lg:hidden ${text}`}>
        {links}
      </div>
      {(() => {
        // Caregiver alerts show as a bar on the customer side (Find care and the like); inside caregiver pages they have their own badges.
        const onCaregiverSide = (here.path === "/dashboard" && here.view === "caregiver") || here.path.startsWith("/messages");
        const nm = un.caregiverMessages.length;
        if (!loggedIn || onCaregiverSide || (newReq === 0 && nm === 0)) return null;
        const parts = [newReq > 0 ? `${newReq} new booking request${newReq === 1 ? "" : "s"}` : "", nm > 0 ? `${nm} unread message${nm === 1 ? "" : "s"} from customers` : ""].filter(Boolean);
        return (
          <div className="flex flex-wrap items-center justify-center gap-3 bg-[#C62828] px-4 py-3 text-white" role="alert">
            <span className="text-base font-extrabold sm:text-lg">⚠ You have {parts.join(" and ")}. Customers are waiting.</span>
            <Link href={newReq > 0 ? "/dashboard?view=caregiver&tab=requests" : "/messages?as=caregiver"} className="rounded-full bg-white px-5 py-2 text-base font-extrabold text-[#C62828] shadow hover:bg-[#FFF1F1]">
              {newReq > 0 ? "Respond now →" : "Read now →"}
            </Link>
          </div>
        );
      })()}
    </div>
  );
}
