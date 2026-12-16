"use client";

import { useState } from "react";
import { supabase, setRememberMe } from "@/lib/supabase";

// Buttons appear only once a provider is switched on (NEXT_PUBLIC_AUTH_GOOGLE / NEXT_PUBLIC_AUTH_APPLE = "1").
const GOOGLE = process.env.NEXT_PUBLIC_AUTH_GOOGLE === "1";
const APPLE = process.env.NEXT_PUBLIC_AUTH_APPLE === "1";

export function SocialLogin({ next }: { next?: string | null }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  if (!GOOGLE && !APPLE) return null;

  async function go(provider: "google" | "apple") {
    setErr(""); setBusy(true);
    setRememberMe(true);
    const to = `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`;
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: to } });
    if (error) { setBusy(false); setErr("We couldn't start that sign-in. Please try again or use your email."); }
  }

  const btn = "flex h-12 w-full items-center justify-center gap-3 rounded-full border border-[#C9D6CC] bg-white text-base font-semibold text-[#26332B] hover:bg-[#F6F8F2] disabled:opacity-60";
  return (
    <div className="mt-6 grid gap-3">
      {GOOGLE && (
        <button type="button" disabled={busy} onClick={() => go("google")} className={btn}>
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-7.9-6.2C.9 16.4 0 20.100 0 24s.9 7.600 2.600 10.800l7.900-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.500-5.800c-2.100 1.400-4.800 2.300-8.400 2.300-6.300 0-11.600-4.200-13.500-9.900l-7.900 6.200C6.500 42.600 14.600 48 24 48z"/></svg>
          Continue with Google
        </button>
      )}
      {APPLE && (
        <button type="button" disabled={busy} onClick={() => go("apple")} className={btn}>
          <svg width="18" height="20" viewBox="0 0 384 512" aria-hidden="true"><path fill="currentColor" d="M318.700 268.700c-.2-36.700 16.400-64.400 50-84.800-18.800-26.900-47.200-41.700-84.700-44.600-35.500-2.800-74.300 20.700-88.500 20.700-15 0-49.400-19.700-76.400-19.700C63.300 141.200 4 184.800 4 273.500q0 39.300 14.400 81.200c12.800 36.700 59 126.700 107.200 125.200 25.200-.6 43-17.900 75.800-17.900 31.800 0 48.300 17.900 76.400 17.900 48.600-.7 90.400-82.500 102.600-119.300-65.200-30.700-61.700-90-61.700-91.900zm-56.600-164.200c27.300-32.400 24.800-61.900 24-72.500-24.100 1.400-52 16.400-67.900 34.900-17.500 19.800-27.800 44.300-25.600 71.900 26.100 2 49.900-11.400 69.500-34.300z"/></svg>
          Continue with Apple
        </button>
      )}
      {err && <p role="alert" className="text-center text-sm text-red-700">{err}</p>}
      <div className="flex items-center gap-3 text-sm text-[#5B6B5F]"><span className="h-px flex-1 bg-[#D9DFCB]" />or use your email<span className="h-px flex-1 bg-[#D9DFCB]" /></div>
    </div>
  );
}
