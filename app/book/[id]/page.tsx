"use client";

import { Suspense } from "react";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../../SiteNav";
import { supabase, SERVICES, type Service } from "@/lib/supabase";

type Provider = {
  id: string;
  display_name: string;
  city: string | null;
  service: Service;
  hourly_rate: number;
  bio: string | null;
};

const field = "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

function BookInner() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [provider, setProvider] = useState<Provider | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [isCustomer, setIsCustomer] = useState(true);
  const [loading, setLoading] = useState(true);
  const [when, setWhen] = useState("");
  const [hours, setHours] = useState("2");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [hoursList, setHoursList] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [hasCard, setHasCard] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) {
        router.replace("/login");
        return;
      }
      setUserId(user.id);
      const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
      setIsCustomer(me?.role === "customer");
      const { data: sa } = await supabase.from("stripe_accounts").select("card_last4").eq("user_id", user.id).maybeSingle();
      setHasCard(!!sa?.card_last4);
      const { data } = await supabase
        .from("provider_profiles")
        .select("id, display_name, city, service, hourly_rate, bio")
        .eq("id", id)
        .eq("status", "approved")
        .maybeSingle();
      setProvider(data as Provider | null);
      const { data: av } = await supabase
        .from("provider_availability")
        .select("weekday, start_time, end_time")
        .eq("provider_id", id)
        .order("weekday");
      const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      setHoursList((av ?? []).map((a) => `${DAYS[a.weekday]} ${a.start_time.slice(0, 5)}-${a.end_time.slice(0, 5)}`));
      setLoading(false);
    })();
  }, [id, router]);

  const h = Number(hours);
  const total = provider && h > 0 ? (provider.hourly_rate * h).toFixed(2) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!provider || !userId) return;
    if (!when) return setError("Please choose a date and time.");
    const start = new Date(when);
    if (!(start.getTime() > Date.now())) return setError("Please choose a time in the future.");
    if (!(h > 0 && h <= 12)) return setError("Hours must be between 1 and 12.");
    if (!hasCard) return setError("Please add a payment card on your dashboard first. You are only charged when the caregiver accepts.");
    setBusy(true);
    const { error: err } = await supabase.from("bookings").insert({
      customer_id: userId,
      provider_id: provider.id,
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
    <main className="min-h-screen bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-md px-6 py-10">
        {loading ? (
          <p className="text-[#5B6B5F]">Loading...</p>
        ) : !provider ? (
          <p>
            This provider isn&apos;t available. <Link href="/providers" className="underline">Back to providers</Link>
          </p>
        ) : !isCustomer ? (
          <p>Provider accounts can&apos;t book care. Sign up with a customer account to book.</p>
        ) : (
          <>
            <h1 className="text-4xl font-extrabold">Book {provider.display_name}</h1>
            <p className="mt-1 text-[#5B6B5F]">
              {SERVICES[provider.service]} · ${provider.hourly_rate}/hr{provider.city ? ` · ${provider.city}` : ""}
            </p>
            {hoursList.length > 0 && (
              <p className="mt-2 text-sm text-[#5B6B5F]">Available: {hoursList.join(" · ")}</p>
            )}
            <p className="mt-2 text-sm text-[#5B6B5F]">You&apos;re only charged when the caregiver accepts. You can cancel up to 5 hours before the job starts.</p>
            <form onSubmit={submit} className="mt-6 grid gap-4">
              <label className="grid gap-1 font-semibold">Date and time
                <input className={field} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              </label>
              <label className="grid gap-1 font-semibold">Hours
                <input className={field} type="number" min={1} max={12} step={0.5} value={hours} onChange={(e) => setHours(e.target.value)} />
              </label>
              <label className="grid gap-1 font-semibold">Details for the provider
                <textarea className={field} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Address area, pet or home details, anything they should know" />
              </label>
              {total && <p className="font-semibold">Estimated total: ${total}</p>}
              <p className="text-sm text-[#5B6B5F]">This sends a request. Nothing is charged until payments are added, and the provider must confirm.</p>
              {error && <p role="alert" className="text-red-700">{error}</p>}
              <button disabled={busy} className="rounded-full bg-[#2F4F43] py-3 text-lg font-semibold text-white disabled:opacity-60">
                {busy ? "Sending..." : "Send booking request"}
              </button>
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
