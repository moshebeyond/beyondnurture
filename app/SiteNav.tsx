"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const serif = { fontFamily: "var(--font-display), serif" };

export default function SiteNav({ variant }: { variant?: "band" }) {
  const router = useRouter();
  const [loggedIn, setLoggedIn] = useState(false);
  const [isCaregiver, setIsCaregiver] = useState(false);

  useEffect(() => {
    async function check(userId?: string) {
      if (!userId) return setIsCaregiver(false);
      const { data } = await supabase.from("provider_profiles").select("id").eq("id", userId).maybeSingle();
      setIsCaregiver(!!data);
    }
    supabase.auth.getSession().then(({ data }) => {
      setLoggedIn(!!data.session);
      check(data.session?.user.id);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setLoggedIn(!!session);
      check(session?.user.id);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    router.push("/");
  }

  void variant;
  const text = "text-[#2F4F43]";
  const button = "text-white shadow-[0_4px_10px_-4px_rgba(120,50,20,.6)]";
  const goldBg = { background: "#B85530" };

  const linkCls = "whitespace-nowrap";
  const links = loggedIn ? (
    <>
      <Link href="/providers" className={linkCls}>Find care</Link>
      {isCaregiver ? (
        <Link href="/dashboard?view=caregiver" className={linkCls}>Caregiver dashboard</Link>
      ) : (
        <Link href="/become-caregiver" className={linkCls}>Become a caregiver</Link>
      )}
      <Link href="/messages" className={linkCls}>Messages</Link>
      <Link href="/dashboard" className={linkCls}>Dashboard</Link>
    </>
  ) : (
    <>
      <Link href="/providers" className={linkCls}>Find care</Link>
      <Link href="/signup?role=provider" className={linkCls}>Become a caregiver</Link>
    </>
  );

  return (
    <div className="bg-white shadow-[0_2px_12px_-8px_rgba(18,65,63,.4)]">
      <nav className={`mx-auto flex h-[68px] w-full max-w-6xl items-center justify-between gap-3 px-4 sm:h-[84px] sm:px-16 ${text}`}>
        <Link
          href="/"
          className="flex items-center gap-2 whitespace-nowrap text-[19px] font-medium text-[#2F4F43] sm:gap-2.5 sm:text-[28px]"
          style={serif}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" width={40} height={40} className="h-8 w-8 sm:h-10 sm:w-10" />
          Beyond Nurture
        </Link>
        <div className="flex items-center gap-4 text-[15px] font-medium sm:gap-7">
          <div className="hidden items-center gap-7 sm:flex">{links}</div>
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
              <Link href="/login" className={linkCls}>Log in</Link>
              <Link
                href="/signup"
                className={`whitespace-nowrap rounded-lg px-4 py-2 font-semibold sm:px-5 sm:py-2.5 ${button}`}
                style={goldBg}
              >
                Sign up
              </Link>
            </>
          )}
        </div>
      </nav>
      {/* Phone: the links sit in a scrollable row under the logo */}
      <div className={`flex gap-5 overflow-x-auto whitespace-nowrap border-t border-[#EEF1E6] px-4 py-2.5 text-[14px] font-medium sm:hidden ${text}`}>
        {links}
      </div>
    </div>
  );
}
