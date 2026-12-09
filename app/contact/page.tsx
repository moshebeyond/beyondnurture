"use client";

import { useState } from "react";
import PageShell from "../PageShell";

const field = "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

export default function Contact() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("general");
  const [message, setMessage] = useState("");
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (trap) return setDone(true); // bots fill the hidden field
    if (!name.trim()) return setError("Please enter your name.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Please enter a valid email address.");
    if (!message.trim()) return setError("Please write a message.");
    setBusy(true);
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), email: email.trim(), topic, message: message.trim() }),
    });
    setBusy(false);
    if (!res.ok) return setError("Your message didn't send. Please try again.");
    setDone(true);
  }

  return (
    <PageShell title="Contact us" intro="Questions, feedback or a problem with a booking? Send us a note, or email hello@beyondnurture.com.">
      {done ? (
        <div className="rounded-2xl border border-[#D9DFCB] bg-white p-6">
          <p className="font-semibold">Thank you. Your message is with us.</p>
          <p className="mt-1 text-[#5B6B5F]">We will reply to the email address you gave.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <label className="grid gap-1 font-semibold">Your name
            <input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" />
          </label>
          <label className="grid gap-1 font-semibold">Email
            <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoComplete="email" />
          </label>
          <label className="grid gap-1 font-semibold">Topic
            <select className={field} value={topic} onChange={(e) => setTopic(e.target.value)}>
              <option value="general">General question</option>
              <option value="booking">A booking</option>
              <option value="caregiver">Becoming a caregiver</option>
              <option value="safety">Safety concern</option>
              <option value="other">Something else</option>
            </select>
          </label>
          <label className="grid gap-1 font-semibold">Message
            <textarea className={field} rows={6} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} />
          </label>
          <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={(e) => setTrap(e.target.value)} className="hidden" name="website" />
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <button disabled={busy} className="rounded-full bg-[#107C65] py-3 text-lg font-semibold text-white disabled:opacity-60">
            {busy ? "Sending..." : "Send message"}
          </button>
          <p className="text-sm text-[#5B6B5F]">In an emergency, call 911. This form is not monitored around the clock.</p>
        </form>
      )}
    </PageShell>
  );
}
