"use client";

import { countLabel, countNoun, hasCount, ratePerHour, usdRate } from "@/lib/headcount";
import { useEffect, useState } from "react";
import { CATEGORY_ASK, SERVICE_CATEGORIES, presetsFor, type OptCategory } from "@/lib/options";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import WhenPicker from "./WhenPicker";
import { supabase, SERVICES, LAUNCH_SERVICES, type Service } from "@/lib/supabase";
import { loginHref } from "@/lib/redirect";
import { cancelRate, statTags } from "@/lib/reliability";
import ReviewsModal from "@/components/ReviewsModal";
import { ReportButton } from "@/components/ReportButton";
import { LANGUAGES } from "@/lib/languages";

type Provider = {
  id: string;
  background_cleared?: boolean;
  agency_id?: string | null;
  caregiver_id?: string | null;
  languages?: string[];
  listing_id: string;
  display_name: string;
  city: string | null;
  service: Service;
  hourly_rate: number;
  bio: string | null;
  photo_url: string | null;
  travel_radius_miles: number;
  min_hours: number;
  max_count: number | null;
  extra_rate: number;
  included_count: number;
  cancel_hours: number;
  lat: number | null;
  lng: number | null;
};

type Stats = {
  provider_id: string;
  response_rate: number | null;
  avg_response_minutes: number | null;
  review_count: number;
  avg_rating: number | null;
  accepted_count?: number;
  caregiver_cancels?: number;
};

type Window = { provider_id: string; listing_id: string | null; weekday: number; start_time: string; end_time: string };

function replyTime(min: number) {
  if (min < 60) return `${Math.max(min, 1)} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} hr` : "over a day";
}

const input = "rounded-xl border border-[#D9DFCB] bg-white px-3 py-2 text-[#26332B]";

export default function Providers() {
  const router = useRouter();
  const [list, setList] = useState<Provider[]>([]);
  const [stats, setStats] = useState<Record<string, Stats>>({});
  const [windows, setWindows] = useState<Record<string, Window[]>>({});
  const [service, setService] = useState<Service | "all">("all");
  const [where, setWhere] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [until, setUntil] = useState("");
  const [hrs, setHrs] = useState("");
  const [lang, setLang] = useState("");
  const [cnt, setCnt] = useState(1);
  const [optsBy, setOptsBy] = useState<Record<string, { category: string; label: string }[]>>({});
  const [picks, setPicks] = useState<Record<string, string[]>>({});
  useEffect(() => { setPicks({}); }, [service]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revFor, setRevFor] = useState<{ id: string; cg?: string | null; name: string } | null>(null);
  const [cgStats, setCgStats] = useState<Record<string, { review_count: number; avg_rating: number }>>({});

  // Read the search from the homepage form (?service=&where=&date=&time=)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const sv = q.get("service");
    if (sv && (LAUNCH_SERVICES as string[]).includes(sv)) { setService(sv as Service); setGone(true); }
    const fromUrl = q.get("where") ?? "";
    setWhere(fromUrl);
    setDate(q.get("date") ?? "");
    setTime(q.get("time") ?? "");
    const c = Number(q.get("count"));
    if (c >= 1 && c <= 10) setCnt(Math.floor(c));
    // Logged-in seekers: prefill their saved ZIP (they can still change it)
    if (!fromUrl) {
      (async () => {
        const { data: s } = await supabase.auth.getSession();
        const uid = s.session?.user.id;
        if (!uid) return;
        // The default saved address is the source of truth; fall back to the first address,
        // then to the older single-address record.
        const [{ data: addrs }, { data: up }] = await Promise.all([
          supabase.from("seeker_addresses").select("zip, is_default").eq("user_id", uid).order("created_at"),
          supabase.from("user_private").select("zip").eq("id", uid).maybeSingle(),
        ]);
        const list = (addrs ?? []) as { zip: string | null; is_default: boolean }[];
        const pick = list.find((a) => a.is_default) ?? list[0];
        const z = String(pick?.zip ?? up?.zip ?? "").trim().slice(0, 5);
        if (/^\d{5}$/.test(z)) setWhere((cur) => cur || z);
        const { data: me } = await supabase.from("profiles").select("languages").eq("id", uid).maybeSingle();
        const first = ((me?.languages as string[] | null) ?? [])[0] ?? "";
        if (first) setLang((cur) => cur || first);
      })();
    }
  }, []);

  useEffect(() => {
    (async () => {
      const { data, error: err } = await supabase
        .from("provider_listings")
        .select("id, caregiver_id, service, hourly_rate, bio, travel_radius_miles, min_hours, max_count, extra_rate, included_count, provider:provider_profiles!provider_id(id, display_name, city, photo_url, travel_radius_miles, cancel_hours, lat, lng, status, background_cleared, agency_id, languages)")
        .order("hourly_rate");
      if (err) {
        setError("We couldn't load caregivers. Please try again.");
        setLoading(false);
        return;
      }
      type Row = { id: string; caregiver_id: string | null; service: Service; hourly_rate: number; bio: string | null; travel_radius_miles: number | null; min_hours: number; max_count: number | null; extra_rate: number; included_count: number; provider: Omit<Provider, "listing_id" | "service" | "hourly_rate" | "bio" | "min_hours" | "max_count" | "extra_rate"> & { status: string } | null };
      const rows: Provider[] = ((data ?? []) as unknown as Row[])
        .filter((r) => r.provider && r.provider.status === "approved" && (!!r.provider.photo_url || !!r.provider.agency_id || r.provider.id.startsWith("00000000-0000-4000-8000-")))
        .map((r) => ({ ...r.provider!, caregiver_id: r.caregiver_id, listing_id: r.id, service: r.service, hourly_rate: r.hourly_rate, bio: r.bio, min_hours: Number(r.min_hours), max_count: r.max_count, extra_rate: Number(r.extra_rate ?? 0), ...(r.travel_radius_miles ? { travel_radius_miles: r.travel_radius_miles } : {}) }));
      const cgIds = Array.from(new Set(rows.map((r) => r.caregiver_id).filter((x): x is string => !!x)));
      if (cgIds.length) {
        const [{ data: cp }, { data: cs }] = await Promise.all([
          supabase.from("agency_caregiver_public").select("id, name, photo_url, bio, languages").in("id", cgIds),
          supabase.rpc("caregiver_stats", { p_ids: cgIds }),
        ]);
        const pm = new Map(((cp ?? []) as { id: string; name: string; photo_url: string | null; bio: string | null; languages: string[] }[]).map((x) => [x.id, x]));
        const sm: Record<string, { review_count: number; avg_rating: number }> = {};
        ((cs ?? []) as { caregiver_id: string; review_count: number; avg_rating: number }[]).forEach((x) => { sm[x.caregiver_id] = { review_count: Number(x.review_count), avg_rating: Number(x.avg_rating) }; });
        setCgStats(sm);
        for (let i = rows.length - 1; i >= 0; i--) {
          const r = rows[i];
          if (!r.caregiver_id) continue;
          const c = pm.get(r.caregiver_id);
          if (!c) { rows.splice(i, 1); continue; }
          rows[i] = { ...r, display_name: c.name, photo_url: c.photo_url, languages: c.languages ?? [], bio: [c.bio, r.bio].filter(Boolean).join("\n\n") || null };
        }
      }
      setList(rows);
      if (rows.length) {
        const { data: lo } = await supabase.from("listing_options").select("listing_id, category, label").in("listing_id", rows.map((r) => r.listing_id));
        const by: Record<string, { category: string; label: string }[]> = {};
        for (const o of (lo ?? []) as { listing_id: string; category: string; label: string }[]) (by[o.listing_id] ??= []).push({ category: o.category, label: o.label });
        setOptsBy(by);
      }
      if (rows.length) {
        const ids = Array.from(new Set(rows.map((r) => r.id)));
        const { data: st } = await supabase
          .from("provider_stats")
          .select("provider_id, response_rate, avg_response_minutes, review_count, avg_rating, accepted_count, caregiver_cancels")
          .in("provider_id", ids);
        const m: Record<string, Stats> = {};
        (st ?? []).forEach((x) => { m[x.provider_id] = x as Stats; });
        setStats(m);
        const { data: av } = await supabase
          .from("provider_availability")
          .select("provider_id, listing_id, weekday, start_time, end_time")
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
    if (!user) return router.push(loginHref());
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
      if (err || !created) return setError(err?.message?.startsWith("blocked") ? "You can't message this caregiver." : "Only customer accounts can message caregivers.");
      id = created.id;
    }
    router.push(`/settings/messages/${id}`);
  }

  const picked = service !== "all";
  const [gone, setGone] = useState(false);
  function pickService(svc: Service) {
    setGone(false);
    setService(svc);
    window.setTimeout(() => setGone(true), 500);
  }
  function backToAll() {
    setService("all");
    setGone(false);
  }
  const zipSearch = /^\d{5}$/.test(where.trim());
  const [here, setHere] = useState<{ zip: string; lat: number; lng: number } | null>(null);
  const [zipBad, setZipBad] = useState(false);
  useEffect(() => {
    const z = where.trim();
    if (!/^\d{5}$/.test(z)) return;
    let live = true;
    fetch(`/api/zip?zip=${z}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!live) return;
        setZipBad(!j);
        setHere(j ? { zip: z, lat: j.lat, lng: j.lng } : null);
      })
      .catch(() => live && setHere(null));
    return () => { live = false; };
  }, [where]);
  const ready = zipSearch && here?.zip === where.trim();
  const miles = (aLat: number, aLng: number, bLat: number, bLng: number) => {
    const R = 3958.8, rad = (d: number) => (d * Math.PI) / 180;
    const x = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  };
  const shown = !ready || !here ? [] : list.filter((p) => {
    if (p.lat == null || p.lng == null) return false;
    if (miles(here.lat, here.lng, p.lat, p.lng) > p.travel_radius_miles) return false;
    if (service !== "all" && p.service !== service) return false;
    if (hrs && Number(p.min_hours) > Number(hrs)) return false;
    if (lang && !(p.languages ?? []).includes(lang)) return false;
    for (const [cat, labels] of Object.entries(picks)) {
      if (labels.length && !(optsBy[p.listing_id] ?? []).some((o) => o.category === cat && labels.includes(o.label))) return false;
    }
    if (hasCount(p.service) && p.max_count != null && cnt > p.max_count) return false;
    if (date) {
      const mine = windows[p.id] ?? [];
      const own = mine.filter((x) => x.listing_id === p.listing_id);
      const wins = own.length ? own : mine.filter((x) => !x.listing_id);
      if (wins.length) {
        const dow = new Date(`${date}T00:00:00`).getDay();
        const day = wins.filter((x) => x.weekday === dow);
        if (!day.length) return false;
        if (time && !day.some((x) => x.start_time.slice(0, 5) <= time && (until ? until <= x.end_time.slice(0, 5) : time < x.end_time.slice(0, 5)))) return false;
      }
    }
    return true;
  }).sort((x, y) => {
    // Caregivers with a high cancellation rate go after the rest; otherwise keep the existing order.
    const bad = (id: string) => { const t = stats[id]; return cancelRate(t?.accepted_count, t?.caregiver_cancels) >= 0.2 ? 1 : 0; };
    return bad(x.id) - bad(y.id);
  });

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="text-4xl font-extrabold">Find care</h1>
        <p className="mt-2 text-[#5B6B5F]">Need someone fast, or not sure who to pick? <Link href="/request" className="font-bold text-[#107C65] underline">Post a request</Link> and let matching caregivers come to you.</p>

        <div
          className="svc-grid mt-6"
          data-picked={picked ? "1" : undefined}
          style={{ ["--pick-cols" as string]: ["senior", "child", "pet", "house"].map((k) => (k === service ? "1fr" : "0fr")).join(" ") }}
        >
          {([
            ["senior", "Senior assistance", "elderly"],
            ["child", "Babysitting", "child"],
            ["pet", "Pet sitting", "pet"],
            ["house", "Housekeeping", "house"],
          ] as const).map(([svc, name, img]) => {
            const on = service === svc;
            const off = picked && !on;
            return (
              <button
                key={svc}
                type="button"
                aria-pressed={on}
                aria-hidden={off && gone ? true : undefined}
                tabIndex={off && gone ? -1 : undefined}
                disabled={picked && on}
                onClick={() => pickService(svc)}
                className={`svc-card group flex min-w-0 flex-col items-center overflow-hidden rounded-2xl border-2 bg-white p-2 pb-3 text-center ${on ? "svc-on border-[#107C65] bg-[#E3F1EA]" : "border-[#D9DFCB]"} ${off ? "svc-off" : ""} ${off && gone ? "svc-gone" : ""}`}
              >
                <div className="svc-img flex w-full items-center justify-center rounded-xl bg-[#FBF8F2] p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/photos/art-${img}.webp`} alt="" className="max-h-full max-w-full object-contain" />
                </div>
                <span className="svc-name mt-2 font-bold">{name}</span>
              </button>
            );
          })}
        </div>
        {picked && (
          <button type="button" onClick={backToAll} className="mt-3 rounded-full border border-[#107C65] px-5 py-2.5 font-semibold text-[#107C65]">
            ← All services
          </button>
        )}

        {service === "all" ? (
          <p className="mt-6 rounded-2xl border border-dashed border-[#D9DFCB] p-6 text-center text-[#5B6B5F]">Choose the kind of care you need to get started.</p>
        ) : (
          <>
        <div className="mt-4 grid gap-3 rounded-2xl border border-[#D9DFCB] bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1.3fr_0.8fr_auto]">
          <label className="grid gap-1 text-sm font-semibold">ZIP code
            <input className={input} value={where} inputMode="numeric" maxLength={5} placeholder="ZIP code" aria-required="true" onChange={(e) => setWhere(e.target.value.replace(/\D/g, "").slice(0, 5))} />
          </label>
          <div className="grid gap-1 text-sm font-semibold ">When
            <WhenPicker date={date} time={time} until={until} onChange={(d, t, u) => { setDate(d); setTime(t); setUntil(u); }} />
          </div>
          <label className="grid gap-1 text-sm font-semibold">Hours needed
            <select className={input} value={hrs} onChange={(e) => setHrs(e.target.value)}>
              <option value="">Any</option>
              {[1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 10, 12].map((h) => <option key={h} value={h}>{h} {h === 1 ? "hour" : "hours"}</option>)}
            </select>
          </label>
          {hasCount(service) && (
            <label className="grid gap-1 text-sm font-semibold">{countLabel(service)}
              <select className={input} value={cnt} onChange={(e) => setCnt(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          )}
          <label className="grid gap-1 text-sm font-semibold">Language
            <select className={input} value={lang} onChange={(e) => setLang(e.target.value)}>
              <option value="">Any</option>
              {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
          <button
            onClick={() => { setWhere(""); setDate(""); setTime(""); setUntil(""); setHrs(""); setCnt(1); setPicks({}); setLang(""); }}
            className="self-end rounded-full border border-[#D9DFCB] px-4 py-2 font-semibold"
          >
            Clear filters
          </button>
        </div>

        {(SERVICE_CATEGORIES[service] ?? []).length > 0 && (
          <div className="mt-3 grid gap-4 rounded-2xl border border-[#D9DFCB] bg-white p-4">
            {(SERVICE_CATEGORIES[service] ?? []).map((cat: OptCategory) => {
              const seen = new Set<string>(presetsFor(cat, service));
              for (const p of list) if (p.service === service) for (const o of optsBy[p.listing_id] ?? []) if (o.category === cat) seen.add(o.label);
              const mine = picks[cat] ?? [];
              return (
                <div key={cat}>
                  <p className="text-sm font-semibold">{CATEGORY_ASK[cat]} <span className="font-normal text-[#5B6B5F]">(pick any)</span></p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[...seen].map((l) => {
                      const on = mine.includes(l);
                      return <button key={l} type="button" aria-pressed={on} onClick={() => setPicks((pk) => ({ ...pk, [cat]: on ? mine.filter((x) => x !== l) : [...mine, l] }))} className={`rounded-full border px-4 py-2 text-sm font-semibold ${on ? "border-[#107C65] bg-[#107C65] text-white" : "border-[#C9D6CC] bg-white"}`}>{l}</button>;
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {zipBad && zipSearch && <p role="alert" className="mt-6 text-red-700">We couldn&apos;t find that ZIP code. Please check it.</p>}
        {!zipSearch && (
          <div className="mt-8 rounded-2xl border border-dashed border-[#D9DFCB] p-8 text-center text-[#5B6B5F]">
            Enter your 5-digit ZIP code above to find care near you.
          </div>
        )}

        {ready && loading && <p className="mt-8 text-[#5B6B5F]">Loading caregivers...</p>}
        {ready && error && <p role="alert" className="mt-8 text-red-700">{error}</p>}
        {ready && !loading && !error && shown.length === 0 && (
          <div className="mt-8 rounded-2xl border border-dashed border-[#D9DFCB] p-8 text-center text-[#5B6B5F]">
            No caregivers cover that ZIP code yet. Try another day or time, or{" "}
            <Link href="/become-caregiver" className="underline">apply as a caregiver</Link>.
          </div>
        )}
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {shown.map((p) => {
            const st0 = stats[p.id];
            const cs = p.caregiver_id ? cgStats[p.caregiver_id] : undefined;
            const st = p.caregiver_id ? (st0 ? { ...st0, review_count: cs?.review_count ?? 0, avg_rating: cs?.avg_rating ?? null } : st0) : st0;
            const bits: string[] = [];
            if (st?.avg_response_minutes != null) bits.push(`Replies in about ${replyTime(st.avg_response_minutes)}`);
            const tags = statTags(st?.accepted_count, st?.caregiver_cancels, st?.response_rate);
            return (
              <article key={p.listing_id} onClick={() => router.push(`/book/${p.id}?listing=${p.listing_id}${cnt > 1 ? `&count=${cnt}` : ""}`)} className="cursor-pointer rounded-2xl border border-[#D9DFCB] bg-white p-5 transition hover:shadow-md">
                <div className="flex items-start gap-3">
                  {p.agency_id && !p.caregiver_id ? (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#107C65] text-2xl font-semibold text-white">✓</div>
                  ) : p.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.photo_url} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#E0662F] text-xl font-semibold text-white">
                      {p.display_name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <h2 className="text-xl font-bold leading-tight">{p.display_name}</h2>
                      {st?.avg_rating != null && st.review_count > 0 ? (
                        <button type="button" onClick={(e) => { e.stopPropagation(); setRevFor({ id: p.id, cg: p.caregiver_id, name: p.display_name }); }} className="whitespace-nowrap text-sm font-semibold text-[#26332B] underline decoration-dotted underline-offset-2" aria-label={`${st.avg_rating} stars, ${st.review_count} reviews. See recent reviews`}>
                          <span className="text-[#E0A21F]">★</span> {st.avg_rating} ({st.review_count})
                        </button>
                      ) : (
                        <span className="text-sm font-semibold text-[#5B6B5F]">New</span>
                      )}
                      {tags.map((t) => <span key={t.text} className={`whitespace-nowrap text-sm font-semibold ${t.bad ? "text-[#B4421A]" : "text-[#5B6B5F]"}`}>{t.text}</span>)}
                    </div>
                    <p className="mt-0.5 text-[15px] font-semibold text-[#26332B]">{SERVICES[p.service]}{p.city ? ` · ${p.city}` : ""}</p>
                  </div>
                </div>
                {bits.length > 0 && <p className="mt-3 text-sm font-semibold text-[#107C65]">{bits.join(" · ")}</p>}
                {(p.languages ?? []).length > 0 && <p className="mt-1 text-sm text-[#5B6B5F]">Speaks {(p.languages ?? []).join(", ")}</p>}
                {p.agency_id ? <p className="mt-1 mr-2 inline-block rounded-full bg-[#E6EEF7] px-3 py-0.5 text-[13px] font-semibold text-[#1F4F82]">✓ Agency verified</p> : p.background_cleared && <p className="mt-1 mr-2 inline-block rounded-full bg-[#E6EEF7] px-3 py-0.5 text-[13px] font-semibold text-[#1F4F82]">✓ Background checked</p>}
                {hasCount(p.service) && p.max_count != null && <p className="mt-1 text-sm text-[#5B6B5F]">Takes up to {p.max_count} {countNoun(p.service, p.max_count)} at a time</p>}
                <p className="mt-1 text-sm text-[#5B6B5F]">Travels up to {p.travel_radius_miles} mi · Free cancel {p.cancel_hours} hr{Number(p.min_hours) > 1 ? ` · ${Number(p.min_hours)} hr minimum` : ""}</p>
                {p.bio && <p className="mt-2 line-clamp-3">{p.bio}</p>}
                <div className="mt-2 text-right" onClick={(e) => e.stopPropagation()}><ReportButton reportedId={p.id} name={p.display_name} className="text-xs font-semibold text-[#5B6B5F] underline" /></div>
                <div className="mt-4 flex flex-col gap-3 border-t border-[#EEF0E6] pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xl font-extrabold">{usdRate(hasCount(p.service) && cnt > 1 ? ratePerHour(p.hourly_rate, p.extra_rate, cnt, p.included_count) : Number(p.hourly_rate))}<span className="text-base font-semibold text-[#5B6B5F]">/hr{hasCount(p.service) && cnt > 1 ? ` for ${cnt} ${countNoun(p.service, cnt)}` : ""}</span></p>
                    {hasCount(p.service) && Number(p.extra_rate) > 0 && <p className="text-sm text-[#5B6B5F]">Includes {p.included_count} {countNoun(p.service, p.included_count)}, +{usdRate(Number(p.extra_rate))}/hr for each additional</p>}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:flex">
                    <button onClick={(e) => { e.stopPropagation(); startChat(p.id); }} className="whitespace-nowrap rounded-full border border-[#107C65] px-5 py-2.5 text-center font-semibold text-[#107C65]">Message</button>
                    <Link href={`/book/${p.id}?listing=${p.listing_id}${cnt > 1 ? `&count=${cnt}` : ""}`} onClick={(e) => e.stopPropagation()} className="whitespace-nowrap rounded-full bg-[#107C65] px-5 py-2.5 text-center font-semibold text-white">View &amp; book</Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
          </>
        )}
      </section>
      {revFor && <ReviewsModal providerId={revFor.id} caregiverId={revFor.cg} name={revFor.name} onClose={() => setRevFor(null)} />}
    </main>
  );
}
