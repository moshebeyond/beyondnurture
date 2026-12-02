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

  void variant;
  const text = "text-[#12413F]";
  const button = "text-[#14302F] shadow-[0_4px_10px_-4px_rgba(138,104,30,.6)]";
  const goldBg = { background: "linear-gradient(180deg,#D9B968,#B8913A)" };

  return (
    <div className="bg-white shadow-[0_2px_12px_-8px_rgba(18,65,63,.4)]">
    <nav
      className={`mx-auto flex h-[84px] w-full max-w-6xl items-center justify-between px-5 sm:px-16 ${text}`}
    >
      <Link
        href="/"
        className="text-[22px] font-medium text-[#12413F] sm:text-[28px]"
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
              className={`rounded-lg px-5 py-2.5 font-semibold ${button}`}
              style={goldBg}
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
