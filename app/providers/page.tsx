"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase, SERVICES, LAUNCH_SERVICES, type Service } from "@/lib/supabase";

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

type Window = { provider_id: string; weekday: number; start_time: string; end_time: string };

function replyTime(min: number) {
  if (min < 60) return `${Math.max(min, 1)} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} hr` : "over a day";
}

const input = "rounded-xl border border-[#CDE8D7] bg-white px-3 py-2 text-[#10331F]";

export default function Providers() {
  const router = useRouter();
  const [list, setList] = useState<Provider[]>([]);
  const [stats, setStats] = useState<Record<string, Stats>>({});
  const [windows, setWindows] = useState<Record<string, Window[]>>({});
  const [service, setService] = useState<Service | "all">("all");
  const [where, setWhere] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Read the search from the homepage form (?service=&where=&date=&time=)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const sv = q.get("service");
    if (sv && (LAUNCH_SERVICES as string[]).includes(sv)) setService(sv as Service);
    setWhere(q.get("where") ?? "");
    setDate(q.get("date") ?? "");
    setTime(q.get("time") ?? "");
  }, []);

  useEffect(() => {
    (async () => {
      const { data, error: err } = await supabase
        .from("provider_profiles")
        .select("id, display_name, city, service, hourly_rate, bio, photo_url, travel_radius_miles")
        .eq("status", "approved")
        .order("hourly_rate");
      if (err) {
        setError("We couldn't load caregivers. Please try again.");
        setLoading(false);
        return;
      }
      const rows = (data ?? []) as Provider[];
      setList(rows);
      if (rows.length) {
        const ids = rows.map((r) => r.id);
        const { data: st } = await supabase
          .from("provider_stats")
          .select("provider_id, response_rate, avg_response_minutes, review_count, avg_rating")
          .in("provider_id", ids);
        const m: Record<string, Stats> = {};
        (st ?? []).forEach((x) => { m[x.provider_id] = x as Stats; });
        setStats(m);
        const { data: av } = await supabase
          .from("provider_availability")
          .select("provider_id, weekday, start_time, end_time")
          .in("provider_id", ids);
        const w: Record<string, Window[]> = {};
        (av ?? []).forEach((x) => { (w[x.provider_id] ||= []).push(x as Window); });
        setWindows(w);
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

  const zipSearch = /^\d{5}$/.test(where.trim());
  const cities = useMemo(
    () => Array.from(new Set(list.map((p) => p.city).filter((c): c is string => !!c))).sort(),
    [list],
  );

  const shown = list.filter((p) => {
    if (service !== "all" && p.service !== service) return false;
    const w = where.trim().toLowerCase();
    if (w && !zipSearch) {
      const c = (p.city ?? "").toLowerCase();
      if (!c || (!c.includes(w) && !w.includes(c))) return false;
    }
    if (date) {
      const wins = windows[p.id] ?? [];
      if (wins.length) {
        const dow = new Date(`${date}T00:00:00`).getDay();
        const day = wins.filter((x) => x.weekday === dow);
        if (!day.length) return false;
        if (time && !day.some((x) => x.start_time.slice(0, 5) <= time && time < x.end_time.slice(0, 5))) return false;
      }
    }
    return true;
  });

  return (
    <main className="min-h-screen bg-[#E9F6EE] text-[#10331F]">
      <SiteNav />
      <section className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="text-4xl font-extrabold">Find care</h1>

        <div className="mt-6 grid gap-3 rounded-2xl border border-[#CDE8D7] bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1.3fr_1fr_1fr_auto]">
          <label className="grid gap-1 text-sm font-semibold">Service
            <select className={input} value={service} onChange={(e) => setService(e.target.value as Service | "all")}>
              <option value="all">All services</option>
              {LAUNCH_SERVICES.map((s) => (<option key={s} value={s}>{SERVICES[s]}</option>))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">Where
            <input className={input} value={where} placeholder="City" onChange={(e) => setWhere(e.target.value)} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">Date
            <input className={input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">Time
            <input className={input} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <button
            onClick={() => { setService("all"); setWhere(""); setDate(""); setTime(""); }}
            className="self-end rounded-full border border-[#CDE8D7] px-4 py-2 font-semibold"
          >
            Clear
          </button>
        </div>

        {cities.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-[#4F6B58]">Browse by city:</span>
            {cities.map((c) => (
              <button
                key={c}
                onClick={() => setWhere(c)}
                className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${where.trim().toLowerCase() === c.toLowerCase() ? "border-[#0B7A48] bg-[#0B7A48] text-white" : "border-[#CDE8D7] bg-white"}`}
              >
                {c}
              </button>
            ))}
          </div>
        )}
        {zipSearch && (
          <p className="mt-3 text-sm text-[#4F6B58]">ZIP code search is coming soon, so we&apos;re showing caregivers from every area. Try a city name to narrow the list.</p>
        )}

        {loading && <p className="mt-8 text-[#4F6B58]">Loading caregivers...</p>}
        {error && <p role="alert" className="mt-8 text-red-700">{error}</p>}
        {!loading && !error && shown.length === 0 && (
          <div className="mt-8 rounded-2xl border border-dashed border-[#CDE8D7] p-8 text-center text-[#4F6B58]">
            No caregivers match that yet. Try another day, time or city, or{" "}
            <Link href="/signup" className="underline">apply as a caregiver</Link>.
          </div>
        )}
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {shown.map((p) => {
            const st = stats[p.id];
            const bits: string[] = [];
            if (st?.avg_rating != null) bits.push(`★ ${st.avg_rating} (${st.review_count})`);
            else bits.push("New");
            if (st?.avg_response_minutes != null) bits.push(`replies in about ${replyTime(st.avg_response_minutes)}`);
            if (st?.response_rate != null) bits.push(`${st.response_rate}% response rate`);
            return (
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
                <p className="mt-2 text-sm font-semibold text-[#0B7A48]">{bits.join(" · ")}</p>
                {p.bio && <p className="mt-2">{p.bio}</p>}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <p className="font-semibold">${p.hourly_rate}/hr</p>
                  <div className="flex gap-2">
                    <button onClick={() => startChat(p.id)} className="rounded-full border border-[#0B7A48] px-5 py-2 font-semibold text-[#0B7A48]">Message</button>
                    <Link href={`/book/${p.id}`} className="rounded-full bg-[#0B7A48] px-5 py-2 font-semibold text-white">Book</Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
