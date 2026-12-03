"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../../SiteNav";
import { supabase, SERVICES, LAUNCH_SERVICES, type Service } from "@/lib/supabase";
import { loginHref } from "@/lib/redirect";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const field = "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

type Day = { on: boolean; start: string; end: string };
const emptyWeek = (): Day[] => DAYS.map(() => ({ on: false, start: "09:00", end: "17:00" }));

export default function ProfileEditor() {
  const router = useRouter();
  const [uid, setUid] = useState("");
  const [status, setStatus] = useState("");
  const [name, setName] = useState("");
  const [service, setService] = useState<Service>("pet");
  const [rate, setRate] = useState("25");
  const [bio, setBio] = useState("");
  const [radius, setRadius] = useState("10");
  const [cancelHours, setCancelHours] = useState("5");
  const [photo, setPhoto] = useState<string | null>(null);
  const [week, setWeek] = useState<Day[]>(emptyWeek());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) return router.replace(loginHref());
      setUid(user.id);
      const { data: pp } = await supabase
        .from("provider_profiles")
        .select("display_name, service, hourly_rate, bio, status, photo_url, travel_radius_miles, cancel_hours")
        .eq("id", user.id)
        .maybeSingle();
      if (!pp) return router.replace("/dashboard");
      setStatus(pp.status);
      setName(pp.display_name);
      setService(pp.service);
      setRate(String(pp.hourly_rate));
      setBio(pp.bio ?? "");
      setRadius(String(pp.travel_radius_miles));
      setCancelHours(String(pp.cancel_hours ?? 5));
      setPhoto(pp.photo_url);
      const { data: av } = await supabase
        .from("provider_availability")
        .select("weekday, start_time, end_time")
        .eq("provider_id", user.id);
      const w = emptyWeek();
      (av ?? []).forEach((a) => {
        w[a.weekday] = { on: true, start: a.start_time.slice(0, 5), end: a.end_time.slice(0, 5) };
      });
      setWeek(w);
      setLoading(false);
    })();
  }, [router]);

  async function uploadPhoto(file: File) {
    setError("");
    setMsg("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setError("Please choose a JPG, PNG or WebP image.");
    if (file.size > 2 * 1024 * 1024) return setError("Please choose an image under 2 MB.");
    setBusy(true);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${uid}/avatar.${ext}`;
    const { error: upErr } = await supabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type });
    if (upErr) {
      setBusy(false);
      return setError("The photo didn't upload. Please try again.");
    }
    const url = `${supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    const { error: dbErr } = await supabase.from("provider_profiles").update({ photo_url: url }).eq("id", uid);
    setBusy(false);
    if (dbErr) return setError("The photo uploaded but couldn't be saved. Please try again.");
    setPhoto(url);
    setMsg("Photo updated.");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    if (!name.trim()) return setError("Please enter the name customers will see.");
    if (!(Number(rate) >= 5)) return setError("Hourly rate must be at least $5.");
    const r = Number(radius);
    if (!(r >= 1 && r <= 100)) return setError("Travel distance must be between 1 and 100 miles.");
    for (let i = 0; i < 7; i++) {
      if (week[i].on && week[i].end <= week[i].start) return setError(`${DAYS[i]}: the end time must be after the start time.`);
    }
    setBusy(true);
    const { error: e1 } = await supabase
      .from("provider_profiles")
      .update({ display_name: name.trim(), service, hourly_rate: Number(rate), bio: bio.trim(), travel_radius_miles: r, cancel_hours: Number(cancelHours) })
      .eq("id", uid);
    if (e1) {
      setBusy(false);
      return setError("We couldn't save your profile. Please try again.");
    }
    const { error: e2 } = await supabase.from("provider_availability").delete().eq("provider_id", uid);
    const rows = week
      .map((d, i) => ({ provider_id: uid, weekday: i, start_time: d.start, end_time: d.end, on: d.on }))
      .filter((d) => d.on)
      .map(({ on, ...rest }) => { void on; return rest; });
    const { error: e3 } = rows.length ? await supabase.from("provider_availability").insert(rows) : { error: null };
    setBusy(false);
    if (e2 || e3) return setError("Your profile saved, but your availability didn't. Please save again.");
    setMsg("Saved.");
  }

  const approved = status === "approved";

  return (
    <main className="min-h-screen bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-2xl px-6 py-10">
        <Link href="/dashboard" className="text-sm font-semibold text-[#107C65] underline">Back to dashboard</Link>
        <h1 className="mt-2 text-4xl font-extrabold">Your profile</h1>
        {loading ? (
          <p className="mt-6 text-[#5B6B5F]">Loading...</p>
        ) : !approved ? (
          <div className="mt-6 rounded-2xl border border-[#D9DFCB] bg-white p-6">
            <p className="font-semibold">Available once you are approved.</p>
            <p className="mt-1 text-[#5B6B5F]">
              We&apos;re reviewing your details. When you&apos;re approved you can set your price, photo, bio, available times and how far you&apos;ll travel.
            </p>
          </div>
        ) : (
          <form onSubmit={save} className="mt-6 grid gap-5">
            <div className="flex items-center gap-4 rounded-2xl border border-[#D9DFCB] bg-white p-5">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="Your profile" className="h-20 w-20 rounded-full object-cover" />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#E0662F] text-3xl font-semibold text-white">
                  {name.trim().charAt(0).toUpperCase() || "?"}
                </div>
              )}
              <label className="grid gap-1 font-semibold">Profile photo
                <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => e.target.files?.[0] && uploadPhoto(e.target.files[0])} className="text-sm font-normal" />
                <span className="text-xs font-normal text-[#5B6B5F]">JPG, PNG or WebP, up to 2 MB. A clear face photo works best.</span>
              </label>
            </div>

            <label className="grid gap-1 font-semibold">Name shown to customers
              <input className={field} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 font-semibold">Service
                <select className={field} value={service} onChange={(e) => setService(e.target.value as Service)}>
                  {LAUNCH_SERVICES.map((s) => (<option key={s} value={s}>{SERVICES[s]}</option>))}
                </select>
              </label>
              <label className="grid gap-1 font-semibold">Your price per hour ($)
                <input className={field} type="number" min={5} value={rate} onChange={(e) => setRate(e.target.value)} />
              </label>
            </div>
            <label className="grid gap-1 font-semibold">About you
              <textarea className={field} rows={4} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Your experience and what you love about the work" />
            </label>
            <label className="grid gap-1 font-semibold">How far will you travel? (miles)
              <input className={field} type="number" min={1} max={100} value={radius} onChange={(e) => setRadius(e.target.value)} />
            </label>

            <label className="grid gap-1 font-semibold">Free cancellation for customers
              <select className={field} value={cancelHours} onChange={(e) => setCancelHours(e.target.value)}>
                {[1, 2, 5, 12, 24, 48, 72].map((h) => (<option key={h} value={h}>Up to {h} hour{h === 1 ? "" : "s"} before the job starts</option>))}
              </select>
              <span className="text-sm font-normal text-[#5B6B5F]">Customers see this before they book. It applies to bookings made after you change it.</span>
            </label>

            <div className="rounded-2xl border border-[#D9DFCB] bg-white p-5">
              <h2 className="text-xl font-bold">When are you available?</h2>
              <p className="text-sm text-[#5B6B5F]">Tick the days you work and set your hours.</p>
              <div className="mt-3 grid gap-2">
                {week.map((d, i) => (
                  <div key={DAYS[i]} className="flex flex-wrap items-center gap-3">
                    <label className="flex w-32 items-center gap-2 font-semibold">
                      <input type="checkbox" checked={d.on} onChange={(e) => setWeek(week.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} />
                      {DAYS[i]}
                    </label>
                    {d.on ? (
                      <>
                        <input type="time" value={d.start} onChange={(e) => setWeek(week.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} className="rounded-lg border border-[#D9DFCB] px-2 py-1" aria-label={`${DAYS[i]} start`} />
                        <span>to</span>
                        <input type="time" value={d.end} onChange={(e) => setWeek(week.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} className="rounded-lg border border-[#D9DFCB] px-2 py-1" aria-label={`${DAYS[i]} end`} />
                      </>
                    ) : (
                      <span className="text-sm text-[#5B6B5F]">Not available</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {error && <p role="alert" className="text-red-700">{error}</p>}
            {msg && <p role="status" className="font-semibold text-[#107C65]">{msg}</p>}
            <button disabled={busy} className="rounded-full bg-[#107C65] py-3 text-lg font-semibold text-white disabled:opacity-60">
              {busy ? "Saving..." : "Save profile"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
