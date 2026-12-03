"use client";

import { useState } from "react";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase } from "@/lib/supabase";

const field =
  "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Please enter a valid email address.");
    setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (err) return setError("We couldn't send the email right now. Please try again in a few minutes.");
    setDone(true);
  }

  return (
    <main className="min-h-screen bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-md px-6 py-10">
        <h1 className="text-4xl font-extrabold">Reset your password</h1>
        {done ? (
          <div className="mt-6 rounded-2xl bg-white p-6">
            <p className="font-semibold">Check your email.</p>
            <p className="mt-1 text-[#5B6B5F]">
              If an account exists for {email}, we sent a link to choose a new password. Check your spam folder too.
            </p>
            <p className="mt-3"><Link href="/login" className="underline">Back to log in</Link></p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 grid gap-4">
            <label className="grid gap-1 font-semibold">Email
              <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <button disabled={busy} className="rounded-full bg-[#107C65] py-3 text-lg font-semibold text-white disabled:opacity-60">
              {busy ? "Sending..." : "Send reset link"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
