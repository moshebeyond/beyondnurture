"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase } from "@/lib/supabase";

const field =
  "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

export default function ResetPassword() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setReady(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("Please use at least 8 characters.");
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) return setError("We couldn't save your new password. The link may have expired. Please request a new one.");
    router.push("/dashboard");
  }

  return (
    <main className="min-h-screen bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-md px-6 py-10">
        <h1 className="text-4xl font-extrabold">Choose a new password</h1>
        {!ready ? (
          <p className="mt-6 text-[#5B6B5F]">
            This link is invalid or has expired. <Link href="/forgot-password" className="underline">Request a new one</Link>.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-6 grid gap-4">
            <label className="grid gap-1 font-semibold">New password
              <input className={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            </label>
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <button disabled={busy} className="rounded-full bg-[#0F6E59] py-3 text-lg font-semibold text-white disabled:opacity-60">
              {busy ? "Saving..." : "Save new password"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
