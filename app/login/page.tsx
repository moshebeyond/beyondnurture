"use client";

import { SocialLogin } from "@/components/SocialLogin";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase, setRememberMe } from "@/lib/supabase";
import { safeNext, afterAuthPath } from "@/lib/redirect";

const field =
  "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signupHref, setSignupHref] = useState("/signup");
  const [remember, setRemember] = useState(true);

  useEffect(() => {
    try {
      const e = window.localStorage.getItem("bn:email");
      if (e) setEmail(e);
    } catch {}
    const n = safeNext(new URLSearchParams(window.location.search).get("next"));
    if (n) setSignupHref(`/signup?next=${encodeURIComponent(n)}`);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    setRememberMe(remember);
    try {
      if (remember) window.localStorage.setItem("bn:email", email.trim().toLowerCase());
      else window.localStorage.removeItem("bn:email");
    } catch {}
    const { error: err } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    setBusy(false);
    if (err) {
      setError("Wrong email or password, or your email isn't confirmed yet.");
      return;
    }
    router.push(afterAuthPath(new URLSearchParams(window.location.search).get("next")));
  }

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-md px-6 py-10">
        <div className="mb-6 grid grid-cols-2 rounded-full bg-[#E3F1EA] p-1 text-center font-semibold">
          <Link href={signupHref} className="rounded-full py-2.5 text-[#107C65] hover:bg-white/60">Create account</Link>
          <Link href="#" aria-current="page" className="rounded-full bg-[#107C65] py-2.5 text-white">Log in</Link>
        </div>
        <h1 className="text-4xl font-extrabold">Log in</h1>
        <SocialLogin next={typeof window === "undefined" ? null : safeNext(new URLSearchParams(window.location.search).get("next"))} />
        <form onSubmit={submit} className="mt-6 grid gap-4">
          <label className="grid gap-1 font-semibold">Email
            <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </label>
          <label className="grid gap-1 font-semibold">Password
            <input className={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
          <label className="flex items-center gap-2 font-semibold"><input type="checkbox" className="h-5 w-5 accent-[#107C65]" checked={remember} onChange={(e) => setRemember(e.target.checked)} />Remember me on this device</label>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <button disabled={busy} className="rounded-full bg-[#107C65] py-3 text-lg font-semibold text-white disabled:opacity-60">
            {busy ? "Logging in..." : "Log in"}
          </button>
          <p className="text-center"><Link href="/forgot-password" className="underline">Forgot password?</Link></p>
          <p className="text-center text-[#5B6B5F]">New here? <Link href={signupHref} className="font-semibold text-[#107C65] underline">Create an account</Link></p>
        </form>
      </section>
    </main>
  );
}
