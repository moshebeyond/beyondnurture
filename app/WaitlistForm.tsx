"use client";

import { useState } from "react";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export default function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"customer" | "provider">("customer");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(clean)) {
      setStatus("error");
      setMessage("Please enter a valid email address.");
      return;
    }
    if (!URL_ || !KEY) {
      setStatus("error");
      setMessage("Sign-ups are not available yet. Please check back soon.");
      return;
    }
    setStatus("sending");
    try {
      const res = await fetch(`${URL_}/rest/v1/waitlist`, {
        method: "POST",
        headers: {
          apikey: KEY,
          Authorization: `Bearer ${KEY}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({ email: clean, role }),
      });
      // 409 means this email is already on the list, which is fine
      if (res.ok || res.status === 409) {
        setStatus("done");
        setMessage("You're on the list. We'll be in touch.");
        setEmail("");
      } else {
        setStatus("error");
        setMessage("Something went wrong. Please try again.");
      }
    } catch {
      setStatus("error");
      setMessage("Could not connect. Check your internet and try again.");
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 grid max-w-md gap-3">
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="radio" name="role" checked={role === "customer"} onChange={() => setRole("customer")} />
          I need care
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="role" checked={role === "provider"} onChange={() => setRole("provider")} />
          I give care
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Your email"
          aria-label="Email address"
          autoComplete="email"
          className="min-w-0 flex-1 rounded-xl border border-[#14A062] bg-white px-4 py-3 text-[#10331F]"
        />
        <button
          type="submit"
          disabled={status === "sending"}
          className="rounded-full bg-[#FFD84D] px-6 py-3 font-semibold text-[#10331F] disabled:opacity-60"
        >
          {status === "sending" ? "Joining..." : "Join the waitlist"}
        </button>
      </div>
      <p role="status" className={status === "error" ? "text-red-300" : "text-[#FFD84D]"}>
        {message}
      </p>
    </form>
  );
}
