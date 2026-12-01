"use client";

import { useEffect, useState } from "react";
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
};

export default function Providers() {
  const [list, setList] = useState<Provider[]>([]);
  const [filter, setFilter] = useState<Service | "all">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data, error: err } = await supabase
        .from("provider_profiles")
        .select("id, display_name, city, service, hourly_rate, bio")
        .eq("status", "approved")
        .order("hourly_rate");
      if (err) setError("We couldn't load providers. Please try again.");
      else setList((data ?? []) as Provider[]);
      setLoading(false);
    })();
  }, []);

  const shown = list.filter((p) => filter === "all" || p.service === filter);

  return (
    <main className="min-h-screen bg-[#F2F6F5] text-[#12302F]">
      <SiteNav />
      <section className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="text-4xl font-extrabold">Find care</h1>
        <div className="mt-6 flex flex-wrap gap-2">
          {(["all", "pet", "house"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={`rounded-full border px-5 py-2 font-semibold ${filter === f ? "border-[#1F6F68] bg-[#1F6F68] text-white" : "border-[#D5E1DF] bg-white"}`}
            >
              {f === "all" ? "All" : SERVICES[f]}
            </button>
          ))}
        </div>

        {loading && <p className="mt-8 text-[#53706D]">Loading providers...</p>}
        {error && <p role="alert" className="mt-8 text-red-700">{error}</p>}
        {!loading && !error && shown.length === 0 && (
          <div className="mt-8 rounded-2xl border border-dashed border-[#B9CBC8] p-8 text-center text-[#53706D]">
            No verified providers yet. We&apos;re reviewing our first applicants.{" "}
            <Link href="/signup" className="underline">Apply as a provider</Link>
          </div>
        )}
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {shown.map((p) => (
            <article key={p.id} className="rounded-2xl border border-[#D5E1DF] bg-white p-5">
              <h2 className="text-xl font-bold">{p.display_name}</h2>
              <p className="text-sm text-[#53706D]">{SERVICES[p.service]}{p.city ? ` · ${p.city}` : ""}</p>
              {p.bio && <p className="mt-2">{p.bio}</p>}
              <div className="mt-3 flex items-center justify-between">
                <p className="font-semibold">${p.hourly_rate}/hr</p>
                <Link href={`/book/${p.id}`} className="rounded-full bg-[#1F6F68] px-5 py-2 font-semibold text-white">Book</Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
