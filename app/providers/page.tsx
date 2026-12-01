"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase, SERVICES, type Service } from "@/lib/supabase";

type Provider = {
  id: string;
  display_name: string;
  city: string | null;
  service: Service;
  hourly_rate: number;
  bio: string | null;
  photo_url: string | null;
  travel_radius_miles: number;
};

type Stats = {
  provider_id: string;
  response_rate: number | null;
  avg_response_minutes: number | null;
  review_count: number;
  avg_rating: number | null;
};

function replyTime(min: number) {
  if (min < 60) return `${Math.max(min, 1)} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} hr` : "over a day";
}

export default function Providers() {
  const router = useRouter();
  const [stats, setStats] = useState<Record<string, Stats>>({});
  const [list, setList] = useState<Provider[]>([]);
  const [filter, setFilter] = useState<Service | "all">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data, error: err } = await supabase
        .from("provider_profiles")
        .select("id, display_name, city, service, hourly_rate, bio, photo_url, travel_radius_miles")
        .eq("status", "approved")
        .order("hourly_rate");
      if (err) setError("We couldn't load providers. Please try again.");
      else {
        const rows = (data ?? []) as Provider[];
        setList(rows);
        if (rows.length) {
          const { data: st } = await supabase
            .from("provider_stats")
            .select("provider_id, response_rate, avg_response_minutes, review_count, avg_rating")
            .in("provider_id", rows.map((r) => r.id));
          const m: Record<string, Stats> = {};
          (st ?? []).forEach((x) => { m[x.provider_id] = x as Stats; });
          setStats(m);
        }
      }
      setLoading(false);
    })();
  }, []);

  async function startChat(providerId: string) {
    setError("");
    const { data: s } = await supabase.auth.getSession();
    const user = s.session?.user;
    if (!user) return router.push("/login");
    const { data: existing } = await supabase
      .from("conversations")
      .select("id")
      .eq("customer_id", user.id)
      .eq("provider_id", providerId)
      .maybeSingle();
    let id = existing?.id as string | undefined;
    if (!id) {
      const { data: created, error: err } = await supabase
        .from("conversations")
        .insert({ customer_id: user.id, provider_id: providerId })
        .select("id")
        .single();
      if (err || !created) return setError("Only customer accounts can message caregivers.");
      id = created.id;
    }
    router.push(`/messages/${id}`);
  }

  const shown = list.filter((p) => filter === "all" || p.service === filter);

  return (
    <main className="min-h-screen bg-[#E9F6EE] text-[#10331F]">
      <SiteNav />
      <section className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="text-4xl font-extrabold">Find care</h1>
        <div className="mt-6 flex flex-wrap gap-2">
          {(["all", "pet", "house"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={`rounded-full border px-5 py-2 font-semibold ${filter === f ? "border-[#0B7A48] bg-[#0B7A48] text-white" : "border-[#CDE8D7] bg-white"}`}
            >
              {f === "all" ? "All" : SERVICES[f]}
            </button>
          ))}
        </div>

        {loading && <p className="mt-8 text-[#4F6B58]">Loading providers...</p>}
        {error && <p role="alert" className="mt-8 text-red-700">{error}</p>}
        {!loading && !error && shown.length === 0 && (
          <div className="mt-8 rounded-2xl border border-dashed border-[#CDE8D7] p-8 text-center text-[#4F6B58]">
            No verified providers yet. We&apos;re reviewing our first applicants.{" "}
            <Link href="/signup" className="underline">Apply as a provider</Link>
          </div>
        )}
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {shown.map((p) => (
            <article key={p.id} className="rounded-2xl border border-[#CDE8D7] bg-white p-5">
              <div className="flex items-center gap-3">
                {p.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.photo_url} alt="" className="h-14 w-14 rounded-full object-cover" />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#14A062] text-xl font-semibold text-white">
                    {p.display_name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <h2 className="text-xl font-bold">{p.display_name}</h2>
                  <p className="text-sm text-[#4F6B58]">
                    {SERVICES[p.service]}{p.city ? ` · ${p.city}` : ""} · travels up to {p.travel_radius_miles} mi
                  </p>
                </div>
              </div>
              {(() => {
                const st = stats[p.id];
                const bits: string[] = [];
                if (st?.avg_rating != null) bits.push(`★ ${st.avg_rating} (${st.review_count})`);
                else bits.push("New");
                if (st?.avg_response_minutes != null) bits.push(`replies in about ${replyTime(st.avg_response_minutes)}`);
                if (st?.response_rate != null) bits.push(`${st.response_rate}% response rate`);
                return <p className="mt-2 text-sm font-semibold text-[#0B7A48]">{bits.join(" · ")}</p>;
              })()}
              {p.bio && <p className="mt-2">{p.bio}</p>}
              <div className="mt-3 flex items-center justify-between gap-2">
                <p className="font-semibold">${p.hourly_rate}/hr</p>
                <div className="flex gap-2">
                  <button onClick={() => startChat(p.id)} className="rounded-full border border-[#0B7A48] px-5 py-2 font-semibold text-[#0B7A48]">Message</button>
                  <Link href={`/book/${p.id}`} className="rounded-full bg-[#0B7A48] px-5 py-2 font-semibold text-white">Book</Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
