"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { safeNext } from "@/lib/redirect";

const serif = { fontFamily: "var(--font-display), serif" };

export default function SiteNav({ variant }: { variant?: "band" | "caregiver" }) {
  const router = useRouter();
  const [loggedIn, setLoggedIn] = useState(false);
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
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setLoggedIn(!!session);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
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
  const lk = (href: string, label: string) => (
    <Link href={href} className={linkCls(href)} aria-current={isOn(href) ? "page" : undefined}>{label}</Link>
  );
  const links = loggedIn ? (
    <>
      {lk("/providers", "Find care")}
      {lk("/dashboard", "My bookings")}
      {lk("/messages", "Messages")}
      {lk("/dashboard?view=caregiver", "Caregiver dashboard")}
      {lk("/settings", "Settings")}
    </>
  ) : (
    <>
      {lk("/providers", "Find care")}
      {lk("/become-caregiver", "Become a caregiver")}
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
          Beyond Nurture
          {dark && <span className="ml-1 hidden rounded-full bg-[#F2A641] px-3 py-1 font-sans text-[12px] font-semibold uppercase tracking-wider text-[#412402] sm:inline">Caregiver mode</span>}
        </Link>
        <div className="flex items-center gap-4 text-[15px] font-medium sm:gap-7">
          <div className="hidden items-center gap-2 lg:flex">{links}</div>
          {loggedIn ? (
            <button
              onClick={signOut}
              className={`whitespace-nowrap rounded-lg px-4 py-2 font-semibold sm:px-5 sm:py-2.5 ${button}`}
              style={goldBg}
            >
              Log out
            </button>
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
    </div>
  );
}
