"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase, SERVICES, LAUNCH_SERVICES, type Service } from "@/lib/supabase";

const field =
  "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

export default function SignUp() {
  const router = useRouter();
  const [role, setRole] = useState<"customer" | "provider">("customer");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("New York");
  const [stateCode, setStateCode] = useState("NY");
  const [zip, setZip] = useState("");
  const [service, setService] = useState<Service>("pet");
  const [rate, setRate] = useState("25");
  const [bio, setBio] = useState("");
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("role") === "provider") setRole("provider");
    if (q.get("role") === "customer") setRole("customer");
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
    if (role === "provider" && !(Number(rate) >= 5)) return setError("Hourly rate must be at least $5.");

    setBusy(true);
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: {
          role,
          full_name: name.trim(),
          phone: phone.trim(),
          street: street.trim(),
          city: city.trim(),
          state: stateCode.trim().toUpperCase(),
          zip: zip.trim(),
          ...(role === "provider" ? { service, hourly_rate: Number(rate), bio: bio.trim() } : ref ? { ref } : {}),
        },
      },
    });
    setBusy(false);
    if (err) return setError(err.message);
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      return setError("An account with this email already exists. Please log in, or use “Forgot password?” on the login page.");
    }
    if (data.session) router.push("/dashboard");
    else setDone(true);
  }

  return (
    <main className="min-h-screen bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-md px-6 py-10">
        <h1 className="text-4xl font-extrabold">Create your account</h1>
        {done ? (
          <div className="mt-6 rounded-2xl bg-white p-6">
            <p className="font-semibold">Check your email.</p>
            <p className="mt-1 text-[#5B6B5F]">
              We sent a confirmation link to {email}. Click it, then <Link href="/login" className="underline">log in</Link>.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 grid gap-4">
            <div className="flex rounded-full border border-[#D9DFCB] bg-white p-1">
              {(["customer", "provider"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  aria-pressed={role === r}
                  className={`flex-1 rounded-full py-2 font-semibold ${role === r ? "bg-[#107C65] text-white" : "text-[#5B6B5F]"}`}
                >
                  {r === "customer" ? "I need care" : "I give care"}
                </button>
              ))}
            </div>
            <p className="text-sm text-[#5B6B5F]">One account works for both. You can book care and give care any time from your dashboard.</p>
            {role === "customer" && ref && (
              <p className="rounded-xl bg-white px-4 py-3 text-sm text-[#5B6B5F]">You were invited by a Beyond Nurture caregiver.</p>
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
            <p className="text-sm text-[#5B6B5F]">Your address and phone are private. They are never shown on your public profile.</p>
            {role === "provider" && (
              <>
                <label className="grid gap-1 font-semibold">Service you offer
                  <select className={field} value={service} onChange={(e) => setService(e.target.value as Service)}>
                    {LAUNCH_SERVICES.map((s) => (<option key={s} value={s}>{SERVICES[s]}</option>))}
                  </select>
                </label>
                <label className="grid gap-1 font-semibold">Hourly rate ($)
                  <input className={field} type="number" min={5} value={rate} onChange={(e) => setRate(e.target.value)} />
                </label>
                <label className="grid gap-1 font-semibold">About you
                  <textarea className={field} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Experience and what you love about the work" />
                </label>
                <p className="text-sm text-[#5B6B5F]">New providers are reviewed and checked before they appear on the site.</p>
              </>
            )}
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <button disabled={busy} className="rounded-full bg-[#107C65] py-3 text-lg font-semibold text-white disabled:opacity-60">
              {busy ? "Creating account..." : "Create account"}
            </button>
            <p className="text-center text-[#5B6B5F]">Already have an account? <Link href="/login" className="underline">Log in</Link></p>
          </form>
        )}
      </section>
    </main>
  );
}
