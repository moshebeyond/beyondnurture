"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../../SiteNav";
import { supabase, SERVICES, type Service } from "@/lib/supabase";
import { loginHref } from "@/lib/redirect";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const field = "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

type Range = { start: string; end: string };
type Day = { on: boolean; ranges: Range[] };
const emptyWeek = (): Day[] => DAYS.map(() => ({ on: false, ranges: [{ start: "09:00", end: "17:00" }] }));

export default function ProfileEditor() {
  const router = useRouter();
  const [uid, setUid] = useState("");
  const [status, setStatus] = useState("");
  const [name, setName] = useState("");
  const [listings, setListings] = useState<{ id: string; service: Service }[]>([]);
  const [scope, setScope] = useState<string>("general");
  const [weeks, setWeeks] = useState<Record<string, Day[]>>({ general: emptyWeek() });
  const [custom, setCustom] = useState<Set<string>>(new Set());
  const [cancelHours, setCancelHours] = useState("5");
  const [photo, setPhoto] = useState<string | null>(null);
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
        .select("display_name, status, photo_url, cancel_hours")
        .eq("id", user.id)
        .maybeSingle();
      if (!pp) return router.replace("/dashboard");
      setStatus(pp.status);
      setName(pp.display_name);
      setCancelHours(String(pp.cancel_hours ?? 5));
      setPhoto(pp.photo_url);
      const { data: ls } = await supabase.from("provider_listings").select("id, service").eq("provider_id", user.id).order("created_at");
      setListings((ls ?? []) as { id: string; service: Service }[]);
      const { data: av } = await supabase
        .from("provider_availability")
        .select("weekday, start_time, end_time, listing_id")
        .eq("provider_id", user.id);
      const all: Record<string, Day[]> = { general: emptyWeek() };
      const own = new Set<string>();
      (ls ?? []).forEach((l) => { all[l.id] = emptyWeek(); });
      (av ?? []).forEach((a) => {
        const k = a.listing_id ?? "general";
        if (!all[k]) all[k] = emptyWeek();
        if (a.listing_id) own.add(a.listing_id);
        const rg = { start: a.start_time.slice(0, 5), end: a.end_time.slice(0, 5) };
        all[k][a.weekday] = all[k][a.weekday].on ? { on: true, ranges: [...all[k][a.weekday].ranges, rg] } : { on: true, ranges: [rg] };
      });
      setWeeks(all);
      setCustom(own);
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
    for (const k of ["general", ...Array.from(custom)]) {
      for (let i = 0; i < 7; i++) {
        const d = weeks[k][i];
        if (!d.on) continue;
        const rs = [...d.ranges].sort((a, b) => a.start.localeCompare(b.start));
        for (let j = 0; j < rs.length; j++) {
          if (!rs[j].start || !rs[j].end || rs[j].end <= rs[j].start) return setError(`${DAYS[i]}: each end time must be after its start time.`);
          if (j > 0 && rs[j].start < rs[j - 1].end) return setError(`${DAYS[i]}: the time frames overlap.`);
        }
      }
    }
    setBusy(true);
    const { error: e1 } = await supabase
      .from("provider_profiles")
      .update({ display_name: name.trim(), cancel_hours: Number(cancelHours) })
      .eq("id", uid);
    if (e1) {
      setBusy(false);
      return setError("We couldn't save your profile. Please try again.");
    }
    const { error: e2 } = await supabase.from("provider_availability").delete().eq("provider_id", uid);
    const rows = ["general", ...Array.from(custom)].flatMap((k) =>
      weeks[k].flatMap((d, i) => (d.on ? d.ranges.map((rg) => ({
        provider_id: uid, weekday: i, start_time: rg.start, end_time: rg.end, listing_id: k === "general" ? null : k,
      })) : [])),
    );
    const { error: e3 } = rows.length ? await supabase.from("provider_availability").insert(rows) : { error: null };
    setBusy(false);
    if (e2 || e3) return setError("Your profile saved, but your availability didn't. Please save again.");
    setMsg("Saved.");
  }

  const approved = status === "approved";

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-2xl px-6 py-10">
        <Link href="/dashboard?view=caregiver&tab=settings" className="text-sm font-semibold text-[#107C65] underline">Back to settings</Link>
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
            <p className="rounded-xl bg-[#E3F1EA] px-4 py-3 text-sm">Price, description and travel distance are set for each service on your <Link href="/dashboard?view=caregiver" className="font-semibold underline">caregiver dashboard</Link>.</p>

            <label className="grid gap-1 font-semibold">Free cancellation for customers
              <select className={field} value={cancelHours} onChange={(e) => setCancelHours(e.target.value)}>
                {[1, 2, 5, 12, 24, 48, 72].map((h) => (<option key={h} value={h}>Up to {h} hour{h === 1 ? "" : "s"} before the job starts</option>))}
              </select>
              <span className="text-sm font-normal text-[#5B6B5F]">Customers see this before they book. It applies to bookings made after you change it.</span>
            </label>

            <div className="rounded-2xl border border-[#D9DFCB] bg-white p-5">
              <h2 className="text-xl font-bold">When are you available?</h2>
              <p className="text-sm text-[#5B6B5F]">Set your general hours, or give a service its own hours.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {[{ id: "general", label: "General (all services)" }, ...listings.map((l) => ({ id: l.id, label: SERVICES[l.service] }))].map((t) => (
                  <button key={t.id} type="button" aria-pressed={scope === t.id} onClick={() => setScope(t.id)}
                    className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${scope === t.id ? "border-[#107C65] bg-[#107C65] text-white" : "border-[#D9DFCB] bg-white"}`}>
                    {t.label}{t.id !== "general" && custom.has(t.id) ? " ✓" : ""}
                  </button>
                ))}
              </div>
              {scope !== "general" && (
                <label className="mt-3 flex items-center gap-2 font-semibold">
                  <input type="checkbox" checked={custom.has(scope)} onChange={(e) => {
                    const n = new Set(custom);
                    if (e.target.checked) { n.add(scope); setWeeks({ ...weeks, [scope]: weeks[scope].some((d) => d.on) ? weeks[scope] : weeks.general.map((d) => ({ ...d })) }); }
                    else n.delete(scope);
                    setCustom(n);
                  }} />
                  Use different hours for this service
                </label>
              )}
              {scope !== "general" && !custom.has(scope) ? (
                <p className="mt-3 text-sm text-[#5B6B5F]">This service follows your general hours.</p>
              ) : (
                <div className="mt-3 grid gap-2">
                  {weeks[scope].map((d, i) => {
                    const set = (patch: Partial<Day>) => setWeeks({ ...weeks, [scope]: weeks[scope].map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                    return (
                      <div key={DAYS[i]} className="flex flex-wrap items-start gap-3">
                        <label className="flex w-32 items-center gap-2 py-1 font-semibold">
                          <input type="checkbox" checked={d.on} onChange={(e) => set({ on: e.target.checked })} />
                          {DAYS[i]}
                        </label>
                        {d.on ? (
                          <div className="grid gap-2">
                            {d.ranges.map((rg, j) => {
                              const setR = (patch: Partial<Range>) => set({ ranges: d.ranges.map((x, k) => (k === j ? { ...x, ...patch } : x)) });
                              return (
                                <div key={j} className="flex flex-wrap items-center gap-2">
                                  <input type="time" value={rg.start} onChange={(e) => setR({ start: e.target.value })} className="rounded-lg border border-[#D9DFCB] px-2 py-1" aria-label={`${DAYS[i]} start`} />
                                  <span>to</span>
                                  <input type="time" value={rg.end} onChange={(e) => setR({ end: e.target.value })} className="rounded-lg border border-[#D9DFCB] px-2 py-1" aria-label={`${DAYS[i]} end`} />
                                  {d.ranges.length > 1 && <button type="button" onClick={() => set({ ranges: d.ranges.filter((_, k) => k !== j) })} aria-label="Remove this time frame" className="rounded-full px-2 text-lg font-bold text-[#B4421A]">×</button>}
                                </div>
                              );
                            })}
                            <button type="button" onClick={() => {
                              const last = d.ranges[d.ranges.length - 1];
                              const h = Math.min(Number(last.end.slice(0, 2)) + 1, 22);
                              set({ ranges: [...d.ranges, { start: `${String(h).padStart(2, "0")}:00`, end: `${String(Math.min(h + 2, 23)).padStart(2, "0")}:00` }] });
                            }} className="w-fit text-sm font-semibold text-[#107C65] underline">+ Add another time frame</button>
                          </div>
                        ) : (
                          <span className="text-sm text-[#5B6B5F]">Not available</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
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
