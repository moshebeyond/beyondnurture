"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { afterAuthPath } from "@/lib/redirect";
import { callApi } from "@/lib/api";

// Where Google / Apple send people back to. supabase-js reads the sign-in from the address,
// then we credit a caregiver's referral link (if any) and continue.
export default function Callback() {
  const router = useRouter();
  const [msg, setMsg] = useState("Signing you in...");

  useEffect(() => {
    let done = false;
    async function finish() {
      if (done) return;
      done = true;
      try {
        const code = localStorage.getItem("bn_ref");
        if (code) { await callApi("/api/referral/claim", { code }); localStorage.removeItem("bn_ref"); }
      } catch {}
      router.replace(afterAuthPath(new URLSearchParams(window.location.search).get("next")));
    }
    const { data: sub } = supabase.auth.onAuthStateChange((ev, session) => { if (session && (ev === "SIGNED_IN" || ev === "INITIAL_SESSION")) finish(); });
    supabase.auth.getSession().then(({ data }) => { if (data.session) finish(); });
    const t = setTimeout(() => { if (!done) setMsg("That didn't work. Please go back and try again, or use your email."); }, 8000);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, [router]);

  return <main className="flex flex-1 items-center justify-center bg-[#FBF8F2] p-10 text-[#5B6B5F]">{msg}</main>;
}
