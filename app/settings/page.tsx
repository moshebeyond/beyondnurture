"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";
import { loginHref } from "@/lib/redirect";
import CardForm from "@/components/CardForm";

const input = "w-full max-w-sm rounded-lg border border-[#C9D6CC] bg-white px-3 py-2";
const row = "grid gap-3 py-5 sm:grid-cols-[240px_1fr]";
const btn = "rounded-lg border border-[#107C65] px-4 py-2 text-sm font-semibold text-[#107C65] disabled:opacity-60";

export default function Settings() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [card, setCard] = useState<{ brand: string; last4: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const [isProv, setIsProv] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [uid, setUid] = useState("");
  const [msg, setMsg] = useState<Record<string, string>>({});
  const say = (k: string, m: string) => setMsg((x) => ({ ...x, [k]: m }));

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return router.replace(loginHref());
      const u = s.session.user;
      setEmail(u.email ?? ""); setUid(u.id);
      const sid = new URLSearchParams(window.location.search).get("session_id");
      const r = await callApi<{ card: { brand: string; last4: string } | null }>("/api/stripe/sync", sid ? { session_id: sid } : {});
      if (r.ok) setCard(r.data.card ?? null);
      const { data: p } = await supabase.from("profiles").select("full_name, phone").eq("id", u.id).maybeSingle();
      setName(p?.full_name ?? ""); setPhone(p?.phone ?? "");
      const { data: pp } = await supabase.from("provider_profiles").select("id").eq("id", u.id).maybeSingle();
      setIsProv(!!pp);
      if (window.location.search) window.history.replaceState(null, "", "/settings");
      setLoading(false);
    })();
  }, [router]);

  async function saveProfile() {
    say("profile", "");
    if (!name.trim()) return say("profile", "Please enter your name.");
    const { error } = await supabase.from("profiles").update({ full_name: name.trim(), phone: phone.trim() || null }).eq("id", uid);
    say("profile", error ? "Could not save. Please try again." : "Saved.");
  }
  async function resetPassword() {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    say("pw", error ? "Could not send the email. Please try again." : `We sent a link to ${email}.`);
  }
  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/");
  }

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-4xl px-6 py-10">
        <h1 className="text-4xl font-extrabold">Settings</h1>
        {loading ? (
          <p className="mt-6 text-[#5B6B5F]">Loading...</p>
        ) : (
          <div className="mt-8 grid gap-8 md:grid-cols-[180px_1fr]">
            <nav className="hidden text-[15px] font-semibold md:block">
              <ul className="sticky top-6 grid gap-1">
                {[["account", "Account"], ["payment", "Payment"], ["security", "Security"], ["more", "More"]].map(([id, label]) => (
                  <li key={id}><a href={`#${id}`} className="block rounded-lg px-3 py-2 text-[#5B6B5F] hover:bg-[#EEF3EE] hover:text-[#26332B]">{label}</a></li>
                ))}
              </ul>
            </nav>

            <div className="grid gap-10">
              <section id="account" className="scroll-mt-6">
                <h2 className="text-xl font-extrabold">Account</h2>
                <div className="mt-2 divide-y divide-[#E3E8D8] border-y border-[#E3E8D8]">
                  <div className={row}><div><p className="font-semibold">Name</p><p className="mt-0.5 text-sm text-[#5B6B5F]">Shown to caregivers you message or book.</p></div><input className={input} value={name} onChange={(e) => setName(e.target.value)} /></div>
                  <div className={row}><div><p className="font-semibold">Phone</p><p className="mt-0.5 text-sm text-[#5B6B5F]">Optional.</p></div><input className={input} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
                  <div className={row}><div><p className="font-semibold">Email</p><p className="mt-0.5 text-sm text-[#5B6B5F]">Used to log in.</p></div><p className="py-2">{email}</p></div>
                  <div className="flex items-center gap-3 py-4"><button onClick={saveProfile} className="rounded-lg bg-[#107C65] px-5 py-2 text-sm font-semibold text-white">Save changes</button>{msg.profile && <span role="status" className="text-sm font-semibold text-[#107C65]">{msg.profile}</span>}</div>
                </div>
              </section>

              <section id="payment" className="scroll-mt-6">
                <h2 className="text-xl font-extrabold">Payment</h2>
                <div className="mt-2 divide-y divide-[#E3E8D8] border-y border-[#E3E8D8]">
                  <div className={row}>
                    <div><p className="font-semibold">Payment card</p><p className="mt-0.5 text-sm text-[#5B6B5F]">Saved securely by Stripe. You are charged only when a caregiver accepts your request.</p></div>
                    <div>
                      {card ? <p className="py-2 font-semibold">{card.brand} ending {card.last4}</p> : <p className="py-2 text-[#5B6B5F]">No card saved yet.</p>}
                      {editing ? (
                        <div className="mt-2 max-w-md"><CardForm label={card ? "Save new card" : "Save card"} onSaved={(c) => { setCard(c); setEditing(false); }} onCancel={() => setEditing(false)} /></div>
                      ) : (
                        <button onClick={() => setEditing(true)} className={btn}>{card ? "Change card" : "Add a card"}</button>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              <section id="security" className="scroll-mt-6">
                <h2 className="text-xl font-extrabold">Security</h2>
                <div className="mt-2 divide-y divide-[#E3E8D8] border-y border-[#E3E8D8]">
                  <div className={row}>
                    <div><p className="font-semibold">Password</p><p className="mt-0.5 text-sm text-[#5B6B5F]">We email you a link to choose a new one.</p></div>
                    <div><button onClick={resetPassword} className={btn}>Email me a reset link</button>{msg.pw && <p role="status" className="mt-2 text-sm font-semibold text-[#107C65]">{msg.pw}</p>}</div>
                  </div>
                </div>
              </section>

              <section id="more" className="scroll-mt-6">
                <h2 className="text-xl font-extrabold">More</h2>
                <div className="mt-2 divide-y divide-[#E3E8D8] border-y border-[#E3E8D8]">
                  <Link href="/dashboard" className="group flex items-center justify-between py-5"><span><span className="block font-semibold">Your bookings</span><span className="mt-0.5 block text-sm text-[#5B6B5F]">Requests, upcoming care and past bookings.</span></span><span className="text-sm font-semibold text-[#107C65] group-hover:underline">Open →</span></Link>
                  {isProv && <a href="/dashboard?view=caregiver&tab=settings" className="group flex items-center justify-between py-5"><span><span className="block font-semibold">Caregiver settings</span><span className="mt-0.5 block text-sm text-[#5B6B5F]">Listings, availability, payouts and verification.</span></span><span className="text-sm font-semibold text-[#107C65] group-hover:underline">Open →</span></a>}
                  <div className="flex items-center justify-between py-5"><span><span className="block font-semibold">Log out</span><span className="mt-0.5 block text-sm text-[#5B6B5F]">Sign out on this device.</span></span><button onClick={signOut} className={btn}>Log out</button></div>
                </div>
              </section>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
