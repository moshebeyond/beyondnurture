"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";
import { loginHref } from "@/lib/redirect";
import CardForm from "@/components/CardForm";
import SeekerBookings from "@/components/SeekerBookings";

const input = "h-12 w-full rounded-[10px] border border-[#C9D6CC] bg-white px-3.5 text-base text-[#26332B]";
const btn = "h-12 rounded-full border border-[#107C65] px-6 text-base font-bold text-[#107C65] disabled:opacity-60";
const SECTIONS = [
  ["account", "Account", "M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c0-4 4-6 8-6s8 2 8 6"],
  ["bookings", "My bookings", "M4 6a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM4 10h16M9 3v4M15 3v4"],
  ["payment", "Payment", "M3 7a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM3 10h18"],
  ["security", "Security", "M7 11V8a5 5 0 0110 0v3M6 11h12a1 1 0 011 1v8a1 1 0 01-1 1H6a1 1 0 01-1-1v-8a1 1 0 011-1z"],
] as const;
const Ico = ({ d }: { d: string }) => <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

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

  const navItem = "flex items-center gap-3 whitespace-nowrap rounded-[10px] px-3.5 py-3 text-base font-semibold";
  const cardCls = "scroll-mt-6 rounded-2xl border border-[#E3E8D8] bg-white p-6 sm:p-9";
  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <h1 className="font-display text-4xl sm:text-[44px] sm:leading-none">Settings</h1>
        {loading ? (
          <p className="mt-6 text-[#5B6B5F]">Loading...</p>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-[230px_1fr] md:gap-14">
            <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto md:sticky md:top-6 md:grid md:content-start md:self-start">
              {SECTIONS.map(([k, label, d]) => (
                <a key={k} href={`#${k}`} className={`${navItem} hover:bg-[#EEF3EE]`}><Ico d={d} />{label}</a>
              ))}
              <a href="#more" className={`${navItem} hover:bg-[#EEF3EE]`}><Ico d="M5 12h.01M12 12h.01M19 12h.01" />More</a>
            </nav>

            <div className="grid max-w-[640px] gap-6">
              <section id="account" className={`${cardCls} grid gap-6`}>
                <div><h2 className="text-2xl font-bold">Account</h2><p className="mt-1.5 text-[#5B6B5F]">How you appear to caregivers you message or book.</p></div>
                <label className="grid gap-2 text-[15px] font-semibold">Name<input className={input} value={name} onChange={(e) => setName(e.target.value)} /></label>
                <label className="grid gap-2 text-[15px] font-semibold"><span>Phone <span className="font-normal text-[#5B6B5F]">Optional</span></span><input className={input} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
                <div className="grid gap-2 text-[15px] font-semibold">Email
                  <div className="flex h-12 items-center rounded-[10px] bg-[#F3F1EA] px-3.5 text-base font-normal text-[#5B6B5F]">{email}</div>
                  <span className="text-sm font-normal text-[#5B6B5F]">This is how you log in.</span>
                </div>
                <div className="flex items-center gap-4 border-t border-[#EEF0E6] pt-5">
                  <button onClick={saveProfile} className="h-12 rounded-full bg-[#107C65] px-7 text-base font-bold text-white">Save changes</button>
                  {msg.profile && <span role="status" className="text-[15px] font-semibold text-[#107C65]">{msg.profile}</span>}
                </div>
              </section>

              <section id="bookings" className={`${cardCls} grid gap-5`}>
                <div><h2 className="text-2xl font-bold">My bookings</h2><p className="mt-1.5 text-[#5B6B5F]">Requests you have sent, upcoming care and past bookings.</p></div>
                <SeekerBookings uid={uid} />
              </section>

              <section id="payment" className={`${cardCls} grid gap-6`}>
                <div><h2 className="text-2xl font-bold">Payment</h2><p className="mt-1.5 text-[#5B6B5F]">Saved securely by Stripe. You are charged only when a caregiver accepts your request.</p></div>
                <div className="flex items-center gap-4 rounded-2xl border border-[#E3E8D8] p-5">
                  <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg bg-[#0B4F40] text-[13px] font-bold tracking-wider text-white">{card ? card.brand.slice(0, 4).toUpperCase() : "CARD"}</div>
                  <div className="min-w-0 flex-1">{card ? (<><p className="text-lg font-bold">{card.brand} ending {card.last4}</p><p className="text-[15px] text-[#5B6B5F]">Used for your bookings</p></>) : <p className="text-[#5B6B5F]">No card saved yet.</p>}</div>
                </div>
                {editing ? (
                  <div className="max-w-md"><CardForm label={card ? "Save new card" : "Save card"} onSaved={(c) => { setCard(c); setEditing(false); }} onCancel={() => setEditing(false)} /></div>
                ) : (
                  <div><button onClick={() => setEditing(true)} className={btn}>{card ? "Change card" : "Add a card"}</button></div>
                )}
              </section>

              <section id="security" className={`${cardCls} grid gap-5`}>
                <div><h2 className="text-2xl font-bold">Security</h2><p className="mt-1.5 text-[#5B6B5F]">Keep your account safe.</p></div>
                <div><p className="font-semibold">Password</p><p className="mt-0.5 text-[15px] text-[#5B6B5F]">We email you a link to choose a new one.</p></div>
                <div><button onClick={resetPassword} className={btn}>Email me a reset link</button></div>
                {msg.pw && <p role="status" className="text-[15px] font-semibold text-[#107C65]">{msg.pw}</p>}
              </section>

              <section id="more" className={`${cardCls} grid gap-1 !py-3 sm:!py-4`}>
                {isProv && <a href="/dashboard?view=caregiver" className="group flex items-center justify-between gap-4 border-b border-[#EEF0E6] py-4"><span><span className="block font-semibold">Caregiver dashboard</span><span className="mt-0.5 block text-[15px] text-[#5B6B5F]">Listings, availability, payouts and verification.</span></span><span className="text-sm font-semibold text-[#107C65] group-hover:underline">Open →</span></a>}
                <div className="flex items-center justify-between gap-4 py-4"><span><span className="block font-semibold">Log out</span><span className="mt-0.5 block text-[15px] text-[#5B6B5F]">Sign out on this device.</span></span><button onClick={signOut} className={btn}>Log out</button></div>
              </section>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
