"use client";

import { SocialLogin } from "@/components/SocialLogin";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase } from "@/lib/supabase";
import { safeNext, afterAuthPath } from "@/lib/redirect";

const field =
  "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

export default function SignUp() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("New York");
  const [stateCode, setStateCode] = useState("NY");
  const [zip, setZip] = useState("");
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [next, setNext] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setNext(safeNext(q.get("next")));
    const r = (q.get("ref") ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12).toUpperCase();
    try {
      if (r) localStorage.setItem("bn_ref", r);
      setRef(r || localStorage.getItem("bn_ref") || "");
    } catch {
      setRef(r);
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim()) return setError("Please enter your full name.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Please enter a valid email address.");
    if (password.length < 8) return setError("Your password needs at least 8 characters.");
    if (phone.replace(/\D/g, "").length < 10) return setError("Please enter a valid phone number.");
    if (!street.trim() || !city.trim()) return setError("Please enter your street address and city.");
    if (!/^[A-Za-z]{2}$/.test(stateCode.trim())) return setError("Please enter your 2-letter state, like NY.");
    if (!/^\d{5}$/.test(zip.trim())) return setError("Please enter a 5-digit ZIP code.");

    setBusy(true);
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login?next=${encodeURIComponent(afterAuthPath(next))}`,
        data: {
          role: "customer",
          full_name: name.trim(),
          phone: phone.trim(),
          street: street.trim(),
          city: city.trim(),
          state: stateCode.trim().toUpperCase(),
          zip: zip.trim(),
          ...(ref ? { ref } : {}),
        },
      },
    });
    setBusy(false);
    if (err) return setError(err.message);
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      return setError("An account with this email already exists. Please log in, or use “Forgot password?” on the login page.");
    }
    if (data.session) router.push(afterAuthPath(next));
    else setDone(true);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNote("");
    const token = code.replace(/\D/g, "");
    if (token.length < 6) return setError("Please enter the 6-digit code from your email.");
    setBusy(true);
    const { error: err } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: "signup" });
    setBusy(false);
    if (err) return setError("That code didn't work. Check it, or tap “Send a new code”.");
    router.push(afterAuthPath(next));
  }

  async function resend() {
    setError("");
    setNote("");
    const { error: err } = await supabase.auth.resend({ type: "signup", email: email.trim().toLowerCase() });
    if (err) return setError(err.message);
    setNote("A new code is on its way.");
  }

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-md px-6 py-10">
        <div className="mb-6 grid grid-cols-2 rounded-full bg-[#E3F1EA] p-1 text-center font-semibold">
          <Link href="#" aria-current="page" className="rounded-full bg-[#107C65] py-2.5 text-white">Create account</Link>
          <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="rounded-full py-2.5 text-[#107C65] hover:bg-white/60">Log in</Link>
        </div>
        <h1 className="text-4xl font-extrabold">Create your account</h1>
        {done ? (
          <form onSubmit={verify} className="mt-6 grid gap-4 rounded-2xl bg-white p-6">
            <div>
              <p className="font-semibold">Check your email.</p>
              <p className="mt-1 text-[#5B6B5F]">We sent a 6-digit code to {email}. Enter it here to finish.</p>
            </div>
            <input
              className={`${field} text-center text-3xl font-bold tracking-[0.4em]`}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              aria-label="6-digit code"
              autoFocus
            />
            {error && <p role="alert" className="text-red-700">{error}</p>}
            {note && <p className="text-[#107C65]">{note}</p>}
            <button disabled={busy} className="rounded-full bg-[#107C65] py-3 text-lg font-semibold text-white disabled:opacity-60">
              {busy ? "Checking..." : "Confirm and continue"}
            </button>
            <button type="button" onClick={resend} className="text-center font-semibold text-[#107C65] underline">Send a new code</button>
          </form>
        ) : (
          <>
          <SocialLogin next={next} />
          <form onSubmit={submit} className="mt-6 grid gap-4">
            <p className="text-sm text-[#5B6B5F]">One account for everything. Book care any time, and become a caregiver later from the menu if you want to give care too.</p>
            {ref && (
              <p className="rounded-xl bg-white px-4 py-3 text-sm text-[#5B6B5F]">You were invited by a Nurtche caregiver.</p>
            )}
            <label className="grid gap-1 font-semibold">Full name
              <input className={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </label>
            <label className="grid gap-1 font-semibold">Email
              <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <label className="grid gap-1 font-semibold">Password
              <input className={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            </label>
            <label className="grid gap-1 font-semibold">Phone number
              <input className={field} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
            </label>
            <label className="grid gap-1 font-semibold">Street address
              <input className={field} value={street} onChange={(e) => setStreet(e.target.value)} autoComplete="street-address" />
            </label>
            <div className="grid grid-cols-[1fr_5rem_7rem] gap-3">
              <label className="grid gap-1 font-semibold">City
                <input className={field} value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" />
              </label>
              <label className="grid gap-1 font-semibold">State
                <input className={field} value={stateCode} maxLength={2} onChange={(e) => setStateCode(e.target.value)} autoComplete="address-level1" />
              </label>
              <label className="grid gap-1 font-semibold">ZIP
                <input className={field} value={zip} maxLength={5} inputMode="numeric" onChange={(e) => setZip(e.target.value)} autoComplete="postal-code" />
              </label>
            </div>
            <p className="text-sm text-[#5B6B5F]">Your address and phone are private. A caregiver only sees them once they confirm your booking.</p>
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <button disabled={busy} className="rounded-full bg-[#107C65] py-3 text-lg font-semibold text-white disabled:opacity-60">
              {busy ? "Creating account..." : "Create account"}
            </button>
            <p className="text-center text-[#5B6B5F]">Already a member? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-semibold text-[#107C65] underline">Log in</Link></p>
          </form>
          </>
        )}
      </section>
    </main>
  );
}
