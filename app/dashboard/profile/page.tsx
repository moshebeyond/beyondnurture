"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import CaregiverShell from "@/components/CaregiverShell";
import { supabase } from "@/lib/supabase";
import TimeOffEditor from "@/components/TimeOffEditor";
import AvailabilityEditor, { checkWeek, emptyWeek, weekFromRows, weekRows, type Day } from "@/components/AvailabilityEditor";
import { loginHref } from "@/lib/redirect";

const field = "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

export default function ProfileEditor() {
  const router = useRouter();
  const [uid, setUid] = useState("");
  const [status, setStatus] = useState("");
  const [name, setName] = useState("");
  const [week, setWeek] = useState<Day[]>(emptyWeek());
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
      if (!pp) return router.replace("/");
      setStatus(pp.status);
      setName(pp.display_name);
      setCancelHours(String(pp.cancel_hours ?? 5));
      setPhoto(pp.photo_url);
      const { data: av } = await supabase
        .from("provider_availability")
        .select("weekday, start_time, end_time")
        .eq("provider_id", user.id)
        .is("listing_id", null);
      setWeek(weekFromRows(av ?? []));
      setLoading(false);
    })();
  }, [router]);

  // Shrinks any photo (including big phone pictures) to a 800px JPEG so it always fits and loads fast.
  async function shrink(file: File): Promise<Blob> {
    const bmp = await createImageBitmap(file);
    const side = Math.min(bmp.width, bmp.height);
    const out = Math.min(800, side);
    const c = document.createElement("canvas");
    c.width = out; c.height = out;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, out, out);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.85));
  }

  async function uploadPhoto(file: File) {
    setError("");
    setMsg("");
    setBusy(true);
    let blob: Blob;
    try {
      blob = await shrink(file);
    } catch {
      setBusy(false);
      return setError("We couldn't read that picture. Please choose a JPG, PNG or WebP photo.");
    }
    const path = `${uid}/avatar.jpg`;
    const { error: upErr } = await supabase.storage.from("avatars").upload(path, blob, { upsert: true, contentType: "image/jpeg" });
    if (upErr) {
      setBusy(false);
      return setError(`The photo didn't upload (${upErr.message}). Please try again.`);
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
    const bad = checkWeek(week);
    if (bad) return setError(bad);
    setBusy(true);
    const { error: e1 } = await supabase
      .from("provider_profiles")
      .update({ display_name: name.trim(), cancel_hours: Number(cancelHours) })
      .eq("id", uid);
    if (e1) {
      setBusy(false);
      return setError("We couldn't save your profile. Please try again.");
    }
    const { error: e2 } = await supabase.from("provider_availability").delete().eq("provider_id", uid).is("listing_id", null);
    const rows = weekRows(week, uid, null);
    const { error: e3 } = rows.length ? await supabase.from("provider_availability").insert(rows) : { error: null };
    setBusy(false);
    if (e2 || e3) return setError("Your profile saved, but your availability didn't. Please save again.");
    setMsg("Saved.");
  }

  const approved = status === "approved";

  const photoCard = (
    <div className="grid gap-2">
            <div className="flex min-w-0 items-center gap-4 rounded-2xl border border-[#D9DFCB] bg-white p-4 sm:p-5">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="Your profile" className="h-20 w-20 shrink-0 rounded-full object-cover" />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[#E0662F] text-3xl font-semibold text-white">
                  {name.trim().charAt(0).toUpperCase() || "?"}
                </div>
              )}
              <label className="grid min-w-0 flex-1 gap-1 font-semibold">Profile photo
                <input type="file" accept="image/*" disabled={busy} onChange={(e) => e.target.files?.[0] && uploadPhoto(e.target.files[0])} className="w-full min-w-0 text-sm font-normal" />
                <span className="break-words text-xs font-normal text-[#5B6B5F]">Any photo works. We crop it to a square. A clear face photo works best.</span>
              </label>
            </div>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {msg && <p role="status" className="font-semibold text-[#107C65]">{msg}</p>}
    </div>
  );

  return (
    <CaregiverShell active="settings">
      <section className="max-w-2xl">
        <Link href="/dashboard?view=caregiver&tab=settings" className="text-sm font-semibold text-[#107C65] underline">Back to settings</Link>
        <h1 className="mt-2 text-4xl font-extrabold">Your profile</h1>
        {loading ? (
          <p className="mt-6 text-[#5B6B5F]">Loading...</p>
        ) : !approved ? (
          <div className="mt-6 grid gap-5">
          {photoCard}
          <div className="rounded-2xl border border-[#D9DFCB] bg-white p-6">
            <p className="font-semibold">The rest is available once you are approved.</p>
            <p className="mt-1 text-[#5B6B5F]">
              We&apos;re reviewing your details. Add your profile photo above now. It is needed for approval. When you&apos;re approved you can set your price, bio, available times and how far you&apos;ll travel.
            </p>
          </div>
          </div>
        ) : (
          <form onSubmit={save} className="mt-6 grid gap-5">
            {photoCard}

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
              <h2 className="text-xl font-bold">Your default hours</h2>
              <p className="text-sm text-[#5B6B5F]">These apply to all your services. To give one service different hours, open it under <Link href="/dashboard?view=caregiver&tab=listings" className="font-semibold underline">My listings</Link>.</p>
              <div className="mt-3"><AvailabilityEditor week={week} onChange={setWeek} /></div>
            </div>

            <div className="rounded-2xl border border-[#D9DFCB] bg-white p-5">
              <h2 className="text-xl font-bold">Days off</h2>
              <p className="mb-3 text-sm text-[#5B6B5F]">Block a whole day, or just some hours of a day. This applies to all your services, and saves right away.</p>
              <TimeOffEditor providerId={uid} listingId={null} />
            </div>

            <button disabled={busy} className="rounded-full bg-[#107C65] py-3 text-lg font-semibold text-white disabled:opacity-60">
              {busy ? "Saving..." : "Save profile"}
            </button>
          </form>
        )}
      </section>
    </CaregiverShell>
  );
}
