"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const serif = { fontFamily: "var(--font-fraunces), serif" };

export default function SiteNav({ variant }: { variant?: "band" }) {
  const router = useRouter();
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setLoggedIn(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) =>
      setLoggedIn(!!session),
    );
    return () => sub.subscription.unsubscribe();
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    router.push("/");
  }

  const band = variant === "band";
  const text = band ? "text-white" : "text-[#10331F]";
  const button = band
    ? "bg-[#FFD84D] text-[#1F2A1E]"
    : "bg-[#14A062] text-white";

  return (
    <nav
      className={`mx-auto flex h-[84px] w-full max-w-6xl items-center justify-between px-5 sm:px-16 ${text}`}
    >
      <Link
        href="/"
        className={`text-[22px] font-semibold sm:text-[26px] ${band ? "" : "text-[#0B7A48]"}`}
        style={serif}
      >
        Beyond Nurture
      </Link>
      <div className="flex items-center gap-4 text-[15px] font-medium sm:gap-7">
        <Link href="/providers" className="hidden sm:inline">
          Find care
        </Link>
        {loggedIn ? (
          <>
            <Link href="/messages">Messages</Link>
            <Link href="/dashboard">Dashboard</Link>
            <button
              onClick={signOut}
              className={`rounded-full px-5 py-2.5 font-semibold ${button}`}
            >
              Log out
            </button>
          </>
        ) : (
          <>
            <Link href="/signup" className="hidden sm:inline">
              Become a caregiver
            </Link>
            <Link href="/login">Log in</Link>
            <Link
              href="/signup"
              className={`rounded-full px-5 py-2.5 font-semibold ${button}`}
            >
              Sign up
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}
