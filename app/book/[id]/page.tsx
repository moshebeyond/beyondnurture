"use client";

import { Suspense } from "react";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../../SiteNav";
import { supabase, SERVICES, type Service } from "@/lib/supabase";
import { callApi } from "@/lib/api";
import Scheduler from "./Scheduler";
import { loginHref } from "@/lib/redirect";

type Provider = {
  id: string;
  display_name: string;
  city: string | null;
  cancel_hours: number;
};
type Listing = { id: string; service: Service; hourly_rate: number; bio: string | null };

const field = "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

function BookInner() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [provider, setProvider] = useState<Provider | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [listingId, setListingId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [isCustomer, setIsCustomer] = useState(true);
  const [loading, setLoading] = useState(true);
  const [guest, setGuest] = useState(false);
  const guestRef = useRef(false);
  const [tick, setTick] = useState(0);
  const [startIso, setStartIso] = useState<string | null>(null);
  const [h, setH] = useState(2);
  const [allAvail, setAllAvail] = useState<{ weekday: number; start_time: string; end_time: string; listing_id: string | null }[]>([]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hasCard, setHasCard] = useState(true);
  const [cardBusy, setCardBusy] = useState(false);
  const [saved, setSaved] = useState<{ startIso: string; hours: number } | null>(null);

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (user) {
        guestRef.current = false;
        setGuest(false);
        setUserId(user.id);
        setIsCustomer(user.id !== id);
        const sid = new URLSearchParams(window.location.search).get("session_id");
        if (sid) {
          // Back from Stripe after saving a card: confirm it, then clean the address bar.
          const r = await callApi<{ card: { last4: string } | null }>("/api/stripe/sync", { session_id: sid });
          setHasCard(!!(r.ok && r.data.card));
          window.history.replaceState(null, "", window.location.pathname);
        } else {
          const { data: sa } = await supabase.from("stripe_accounts").select("card_last4").eq("user_id", user.id).maybeSingle();
          setHasCard(!!sa?.card_last4);
        }
      } else {
        guestRef.current = true;
        setGuest(true);
      }
      // Picked a time before signing up? Put it back.
      try {
        const raw = sessionStorage.getItem(`bn:book:${id}`);
        if (raw && user) {
          const v = JSON.parse(raw) as { startIso: string; hours: number; notes: string; at: number };
          if (Date.now() - v.at < 6 * 3600 * 1000 && Date.parse(v.startIso) > Date.now()) {
            setSaved({ startIso: v.startIso, hours: v.hours });
            setNotes(v.notes ?? "");
          }
          sessionStorage.removeItem(`bn:book:${id}`);
        }
      } catch {}
      const { data } = await supabase
        .from("provider_profiles")
        .select("id, display_name, city, cancel_hours")
        .eq("id", id)
        .eq("status", "approved")
        .maybeSingle();
      setProvider(data as Provider | null);
      const { data: ls } = await supabase
        .from("provider_listings")
        .select("id, service, hourly_rate, bio")
        .eq("provider_id", id)
        .order("hourly_rate");
      const lst = (ls ?? []) as Listing[];
      setListings(lst);
      const want = new URLSearchParams(window.location.search).get("listing");
      setListingId(lst.find((l) => l.id === want)?.id ?? lst[0]?.id ?? null);
      const { data: av } = await supabase
        .from("provider_availability")
        .select("weekday, start_time, end_time, listing_id")
        .eq("provider_id", id)
        .order("weekday");
      setAllAvail((av ?? []) as { weekday: number; start_time: string; end_time: string; listing_id: string | null }[]);
      setLoading(false);
    })();
  }, [id, router, tick]);

  // If the login finishes restoring after the first check, load the page again instead of staying on the sign-in prompt.
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session && guestRef.current) {
        guestRef.current = false;
        setGuest(false);
        setLoading(true);
        setTick((t) => t + 1);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const chosen = listings.find((l) => l.id === listingId) ?? null;
  const own = allAvail.filter((a) => a.listing_id === listingId);
  const avail = own.length ? own : allAvail.filter((a) => !a.listing_id);
  const hoursList = avail.map((a) => `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][a.weekday]} ${a.start_time.slice(0, 5)}-${a.end_time.slice(0, 5)}`);
  const total = chosen && h > 0 ? (chosen.hourly_rate * h).toFixed(2) : null;

  function signUpToBook(mode: "signup" | "login") {
    try {
      sessionStorage.setItem(`bn:book:${id}`, JSON.stringify({ startIso, hours: h, notes, at: Date.now() }));
    } catch {}
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    router.push(`/${mode}?next=${next}`);
  }

  async function addCard() {
    setError("");
    setCardBusy(true);
    const r = await callApi<{ url?: string }>("/api/stripe/card", { return_to: `/book/${id}${listingId ? `?listing=${listingId}` : ""}` });
    if (r.ok && r.data.url) window.location.href = r.data.url;
    else {
      setError(r.data.error ?? "Could not open the secure card page. Please try again.");
      setCardBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!provider || !userId) return;
    if (!startIso) return setError("Please choose a day and a start time.");
    const start = new Date(startIso);
    if (!(start.getTime() > Date.now())) return setError("Please choose a time in the future.");
    if (!hasCard) return setError("Please add a payment card first. You are only charged when the caregiver accepts.");
    setBusy(true);
    const { error: err } = await supabase.from("bookings").insert({
      customer_id: userId,
      provider_id: provider.id,
      listing_id: listingId,
      starts_at: start.toISOString(),
      hours: h,
      notes: notes.trim() || null,
    });
    setBusy(false);
    if (err) {
      return setError(
        err.message.includes("not available")
          ? "That caregiver isn't available at that time. Please check their hours below."
          : "We couldn't send your request. Please try again.",
      );
    }
    router.push("/dashboard");
  }

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-md px-6 py-10">
        {loading ? (
          <p className="text-[#5B6B5F]">Loading...</p>
        ) : !provider ? (
          <p>
            This provider isn&apos;t available. <Link href="/providers" className="underline">Back to providers</Link>
          </p>
        ) : !isCustomer ? (
          <p>This is your own listing, so you can&apos;t book it. Browse other caregivers to book care.</p>
        ) : (
          <>
            <h1 className="text-4xl font-extrabold">Book {provider.display_name}</h1>
            <div className="mt-2"><span className="inline-flex items-center gap-1 rounded-full bg-[#E3F1EA] px-2.5 py-0.5 text-[13px] font-semibold text-[#107C65]"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>ID verified</span></div>
            <p className="mt-1 text-[#5B6B5F]">
              {chosen ? `${SERVICES[chosen.service]} · $${chosen.hourly_rate}/hr` : ""}{provider.city ? ` · ${provider.city}` : ""}
            </p>
            {chosen?.bio && <p className="mt-2">{chosen.bio}</p>}
            {hoursList.length > 0 && (
              <p className="mt-2 text-sm text-[#5B6B5F]">Available: {hoursList.join(" · ")}</p>
            )}
            <p className="mt-2 text-sm text-[#5B6B5F]">You&apos;re only charged when the caregiver accepts. You can cancel up to {provider.cancel_hours} hour{provider.cancel_hours === 1 ? "" : "s"} before the job starts.</p>
            <form onSubmit={submit} className="mt-6 grid gap-4">
              <Scheduler key={(listingId ?? "none") + (saved ? "s" : "")} initial={saved} providerId={provider.id} avail={avail} onChange={(iso, hh) => { setStartIso(iso); setH(hh); }} />
              <label className="grid gap-1 font-semibold">Details for the provider
                <textarea className={field} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Address area, pet or home details, anything they should know" />
              </label>
              {total && <p className="font-semibold">Estimated total: ${total}</p>}
              <p className="text-sm text-[#5B6B5F]">This sends a request. The caregiver must accept before you are charged.</p>
              {error && <p role="alert" className="text-red-700">{error}</p>}
              {guest ? (
                <>
                  <button type="button" disabled={!startIso} onClick={() => signUpToBook("signup")} className="rounded-full bg-[#E0662F] py-3 text-lg font-semibold text-white disabled:opacity-60">
                    {startIso ? "Sign up to send request" : "Choose a time to continue"}
                  </button>
                  {startIso && (
                    <p className="-mt-2 text-center text-sm text-[#5B6B5F]">
                      Already have an account?{" "}
                      <button type="button" onClick={() => signUpToBook("login")} className="font-semibold text-[#107C65] underline">Log in</button>
                    </p>
                  )}
                  <p className="-mt-2 text-center text-sm text-[#5B6B5F]">You only add a card at the last step, and you are charged only when the caregiver accepts.</p>
                </>
              ) : startIso && !hasCard ? (
                <button type="button" disabled={cardBusy} onClick={addCard} className="rounded-full bg-[#E0662F] py-3 text-lg font-semibold text-white disabled:opacity-60">
                  {cardBusy ? "Opening..." : "Add a card to send request"}
                </button>
              ) : (
                <button disabled={busy || !hasCard || !startIso} className="rounded-full bg-[#107C65] py-3 text-lg font-semibold text-white disabled:opacity-60">
                  {busy ? "Sending..." : "Send booking request"}
                </button>
              )}
              {!guest && startIso && !hasCard && <p className="-mt-2 text-center text-sm text-[#5B6B5F]">Saved securely by Stripe. You are charged only when the caregiver accepts.</p>}
            </form>
          </>
        )}
      </section>
    </main>
  );
}

export default function Book() {
  return (
    <Suspense fallback={null}>
      <BookInner />
    </Suspense>
  );
}
