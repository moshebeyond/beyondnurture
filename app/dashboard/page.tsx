"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase, SERVICES, type Service } from "@/lib/supabase";

type Profile = { role: "customer" | "provider"; full_name: string; city: string | null };
type Provider = { display_name: string; service: Service; hourly_rate: number; status: string; bio: string | null; photo_url: string | null; travel_radius_miles: number };
type Booking = {
  id: string;
  starts_at: string;
  hours: number;
  notes: string | null;
  status: "requested" | "confirmed" | "completed" | "cancelled";
  customer: { full_name: string } | null;
  provider: { display_name: string; hourly_rate: number } | null;
};

const STATUS_LABEL: Record<Booking["status"], string> = {
  requested: "Waiting for provider",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

export default function Dashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [provider, setProvider] = useState<Provider | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadBookings = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("bookings")
      .select(
        "id, starts_at, hours, notes, status, customer:profiles!customer_id(full_name), provider:provider_profiles!provider_id(display_name, hourly_rate)"
      )
      .order("starts_at", { ascending: false });
    if (err) setError("We couldn't load your bookings.");
    else setBookings((data ?? []) as unknown as Booking[]);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) {
        router.replace("/login");
        return;
      }
      const { data: p } = await supabase
        .from("profiles")
        .select("role, full_name, city")
        .eq("id", user.id)
        .maybeSingle();
      setProfile(p as Profile | null);
      if (p?.role === "provider") {
        const { data: pp } = await supabase
          .from("provider_profiles")
          .select("display_name, service, hourly_rate, status, bio, photo_url, travel_radius_miles")
          .eq("id", user.id)
          .maybeSingle();
        setProvider(pp as Provider | null);
      }
      await loadBookings();
      setLoading(false);
    })();
  }, [router, loadBookings]);

  async function setStatus(id: string, status: Booking["status"]) {
    setError("");
    const { error: err } = await supabase.from("bookings").update({ status }).eq("id", id);
    if (err) setError("That change isn't allowed or didn't save. Please refresh and try again.");
    await loadBookings();
  }

  const isProvider = profile?.role === "provider";

  return (
    <main className="min-h-screen bg-[#E9F6EE] text-[#10331F]">
      <SiteNav />
      <section className="mx-auto max-w-3xl px-6 py-10">
        {loading ? (
          <p className="text-[#4F6B58]">Loading your account...</p>
        ) : !profile ? (
          <p>We couldn&apos;t find your profile. Please log out and sign up again.</p>
        ) : (
          <>
            <h1 className="text-4xl font-extrabold">Welcome, {profile.full_name}</h1>
            <p className="mt-1 text-[#4F6B58]">
              {isProvider ? "Provider account" : "Customer account"}
              {profile.city ? ` · ${profile.city}` : ""}
            </p>

            {isProvider && provider && (
              <div className="mt-6 rounded-2xl border border-[#CDE8D7] bg-white p-6">
                <h2 className="text-xl font-bold">Your listing</h2>
                <p className="mt-2">{SERVICES[provider.service]} · ${provider.hourly_rate}/hr · travels up to {provider.travel_radius_miles} mi</p>
                {provider.bio && <p className="mt-1 text-[#4F6B58]">{provider.bio}</p>}
                <p className="mt-3 rounded-lg bg-[#FCE9B8] px-3 py-2 text-sm font-semibold">
                  {provider.status === "approved"
                    ? "Approved: your listing is visible to customers."
                    : provider.status === "suspended"
                    ? "Suspended: please contact support."
                    : "Pending review: we'll check your details before your listing goes live."}
                </p>
                {provider.status === "approved" && (
                  <Link href="/dashboard/profile" className="mt-4 inline-block rounded-full bg-[#0B7A48] px-5 py-2 font-semibold text-white">
                    Edit profile, photo and availability
                  </Link>
                )}
              </div>
            )}

            {!isProvider && (
              <Link href="/providers" className="mt-6 inline-block rounded-full bg-[#0B7A48] px-6 py-2 font-semibold text-white">
                Find care
              </Link>
            )}

            <h2 className="mt-10 text-2xl font-extrabold">{isProvider ? "Booking requests" : "Your bookings"}</h2>
            {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
            {bookings.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed border-[#CDE8D7] p-6 text-[#4F6B58]">
                {isProvider
                  ? "No requests yet. Customers will appear here once your listing is approved."
                  : "No bookings yet. Find a provider and send your first request."}
              </p>
            ) : (
              <div className="mt-4 grid gap-3">
                {bookings.map((b) => {
                  const who = isProvider ? b.customer?.full_name ?? "Customer" : b.provider?.display_name ?? "Provider";
                  const total = b.provider ? (b.provider.hourly_rate * b.hours).toFixed(2) : null;
                  return (
                    <article key={b.id} className="rounded-2xl border border-[#CDE8D7] bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-lg font-bold">{who}</h3>
                        <span className="rounded-full bg-[#E9F6EE] px-3 py-1 text-sm font-semibold">
                          {STATUS_LABEL[b.status]}
                        </span>
                      </div>
                      <p className="mt-1 text-[#4F6B58]">
                        {new Date(b.starts_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · {b.hours} hr
                        {total ? ` · $${total}` : ""}
                      </p>
                      {b.notes && <p className="mt-2">{b.notes}</p>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {isProvider && b.status === "requested" && (
                          <>
                            <button onClick={() => setStatus(b.id, "confirmed")} className="rounded-full bg-[#0B7A48] px-4 py-2 font-semibold text-white">Confirm</button>
                            <button onClick={() => setStatus(b.id, "cancelled")} className="rounded-full border border-[#CDE8D7] px-4 py-2 font-semibold">Decline</button>
                          </>
                        )}
                        {isProvider && b.status === "confirmed" && (
                          <>
                            <button onClick={() => setStatus(b.id, "completed")} className="rounded-full bg-[#0B7A48] px-4 py-2 font-semibold text-white">Mark completed</button>
                            <button onClick={() => setStatus(b.id, "cancelled")} className="rounded-full border border-[#CDE8D7] px-4 py-2 font-semibold">Cancel</button>
                          </>
                        )}
                        {!isProvider && (b.status === "requested" || b.status === "confirmed") && (
                          <button onClick={() => setStatus(b.id, "cancelled")} className="rounded-full border border-[#CDE8D7] px-4 py-2 font-semibold">Cancel booking</button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
