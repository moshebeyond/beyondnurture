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

  return (
    <div className="bg-white shadow-[0_2px_12px_-8px_rgba(18,65,63,.4)]">
    <nav
      className={`mx-auto flex h-[84px] w-full max-w-6xl items-center justify-between px-5 sm:px-16 ${text}`}
    >
      <Link
        href="/"
        className="flex items-center gap-2.5 text-[22px] font-medium text-[#2F4F43] sm:text-[28px]"
        style={serif}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="" width={40} height={40} className="h-9 w-9 sm:h-10 sm:w-10" />
        Beyond Nurture
      </Link>
      <div className="flex items-center gap-4 text-[15px] font-medium sm:gap-7">
        <Link href="/providers" className="hidden sm:inline">
          Find care
        </Link>
        {loggedIn ? (
          <>
            {isCaregiver ? (
              <Link href="/dashboard?view=caregiver" className="hidden sm:inline">Caregiver dashboard</Link>
            ) : (
              <Link href="/become-caregiver" className="hidden sm:inline">Become a caregiver</Link>
            )}
            <Link href="/messages">Messages</Link>
            <Link href="/dashboard">Dashboard</Link>
            <button
              onClick={signOut}
              className={`rounded-lg px-5 py-2.5 font-semibold ${button}`}
              style={goldBg}
            >
              Log out
            </button>
          </>
        ) : (
          <>
            <Link href="/signup?role=provider" className="hidden sm:inline">
              Become a caregiver
            </Link>
            <Link href="/login">Log in</Link>
            <Link
              href="/signup"
              className={`rounded-lg px-5 py-2.5 font-semibold ${button}`}
              style={goldBg}
            >
              Sign up
            </Link>
          </>
        )}
      </div>
    </nav>
    </div>
  );
}
