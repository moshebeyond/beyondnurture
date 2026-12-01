"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase, SERVICES, LAUNCH_SERVICES, type Service } from "@/lib/supabase";

const field =
  "w-full rounded-xl border border-[#D5E1DF] bg-white px-4 py-3 text-[#12302F]";

export default function SignUp() {
  const router = useRouter();
  const [role, setRole] = useState<"customer" | "provider">("customer");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("New York");
  const [service, setService] = useState<Service>("pet");
  const [rate, setRate] = useState("25");
  const [bio, setBio] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim()) return setError("Please enter your full name.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Please enter a valid email address.");
    if (password.length < 8) return setError("Your password needs at least 8 characters.");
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
          city: city.trim(),
          ...(role === "provider" ? { service, hourly_rate: Number(rate), bio: bio.trim() } : {}),
        },
      },
    });
    setBusy(false);
    if (err) return setError(err.message);
    if (data.session) router.push("/dashboard");
    else setDone(true);
  }

  return (
    <main className="min-h-screen bg-[#F2F6F5] text-[#12302F]">
      <SiteNav />
      <section className="mx-auto max-w-md px-6 py-10">
        <h1 className="text-4xl font-extrabold">Create your account</h1>
        {done ? (
          <div className="mt-6 rounded-2xl bg-white p-6">
            <p className="font-semibold">Check your email.</p>
            <p className="mt-1 text-[#53706D]">
              We sent a confirmation link to {email}. Click it, then <Link href="/login" className="underline">log in</Link>.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 grid gap-4">
            <div className="flex rounded-full border border-[#D5E1DF] bg-white p-1">
              {(["customer", "provider"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  aria-pressed={role === r}
                  className={`flex-1 rounded-full py-2 font-semibold ${role === r ? "bg-[#1F6F68] text-white" : "text-[#53706D]"}`}
                >
                  {r === "customer" ? "I need care" : "I give care"}
                </button>
              ))}
            </div>
            <label className="grid gap-1 font-semibold">Full name
              <input className={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </label>
            <label className="grid gap-1 font-semibold">Email
              <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <label className="grid gap-1 font-semibold">Password
              <input className={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            </label>
            <label className="grid gap-1 font-semibold">City
              <input className={field} value={city} onChange={(e) => setCity(e.target.value)} />
            </label>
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
                <p className="text-sm text-[#53706D]">New providers are reviewed and checked before they appear on the site.</p>
              </>
            )}
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <button disabled={busy} className="rounded-full bg-[#1F6F68] py-3 text-lg font-semibold text-white disabled:opacity-60">
              {busy ? "Creating account..." : "Create account"}
            </button>
            <p className="text-center text-[#53706D]">Already have an account? <Link href="/login" className="underline">Log in</Link></p>
          </form>
        )}
      </section>
    </main>
  );
}
