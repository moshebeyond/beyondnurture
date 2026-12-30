"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useSettings } from "./ctx";
import LanguagePicker from "@/components/LanguagePicker";

const input = "h-12 w-full rounded-[10px] border border-[#C9D6CC] bg-white px-3.5 text-base text-[#26332B]";
const card = "rounded-2xl border border-[#E3E8D8] bg-white p-6 sm:p-9";

type Addr = { id: string; label: string; street: string; city: string; state: string; zip: string; is_default: boolean };

export default function Account() {
  return (
    <div className="grid gap-6">
      <Details />
      <Languages />
      <Addresses />
      <Blocked />
    </div>
  );
}

function Languages() {
  const { uid } = useSettings();
  const [langs, setLangs] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => { void (async () => { const { data } = await supabase.from("profiles").select("languages").eq("id", uid).maybeSingle(); setLangs((data?.languages as string[] | null) ?? []); setReady(true); })(); }, [uid]);
  return (
    <div className={card}>
      <h2 className="text-2xl font-bold">Languages</h2>
      <p className="mt-1.5 text-[#5B6B5F]">Choose the languages you speak. Your first choice is used as the default when you search for care.</p>
      {ready && <div className="mt-5"><LanguagePicker value={langs} onChange={async (v) => { setLangs(v); await supabase.from("profiles").update({ languages: v }).eq("id", uid); }} /></div>}
    </div>
  );
}

function Details() {
  const { uid, email } = useSettings();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState("");
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    const { data: p } = await supabase.from("profiles").select("full_name").eq("id", uid).maybeSingle();
    const { data: a } = await supabase.from("user_private").select("phone").eq("id", uid).maybeSingle();
    setName(p?.full_name ?? "");
    setPhone(a?.phone ?? "");
    setReady(true);
  }, [uid]);

  useEffect(() => { void (async () => { await load(); })(); }, [load]);

  async function save() {
    setMsg("");
    if (!name.trim()) return setMsg("Please enter your name.");
    const ph = phone.trim() || null;
    const { error: e2 } = await supabase.from("user_private").upsert({ id: uid, phone: ph }, { onConflict: "id" });
    const { data: done, error: e1 } = await supabase.from("profiles").update({ full_name: name.trim(), phone: ph }).eq("id", uid).select("id");
    const error = e1 || e2 || (done && done.length === 0 ? { message: "no row" } : null);
    if (error) { console.error("account save", error); return setMsg("Could not save: " + (error.message ?? "please try again") + "."); }
    await load();
    setEditing(false);
    setMsg("Saved.");
  }

  return (
    <div className={card}>
      <h1 className="text-2xl font-bold">Account</h1>
      <p className="mt-1.5 text-[#5B6B5F]">Caregivers see your name. Your phone and addresses stay private and are only shared with a caregiver once they confirm your booking.</p>
      {!ready ? <p className="mt-6 text-[#5B6B5F]">Loading...</p> : !editing ? (
        <div className="mt-6 grid gap-5">
          <Row label="Name" value={name} />
          <Row label="Phone" value={phone} />
          <Row label="Email" value={email} note="This is how you log in." />
          <div className="flex flex-wrap items-center gap-4 border-t border-[#EEF0E6] pt-5">
            <button onClick={() => { setMsg(""); setEditing(true); }} className="h-12 rounded-full bg-[#107C65] px-7 text-base font-bold text-white">Edit</button>
            {msg && <span role="status" className="text-[15px] font-semibold text-[#107C65]">{msg}</span>}
          </div>
        </div>
      ) : (
        <div className="mt-6 grid gap-6">
          <label className="grid gap-2 text-[15px] font-semibold">Name<input className={input} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="grid gap-2 text-[15px] font-semibold"><span>Phone <span className="font-normal text-[#5B6B5F]">Optional</span></span><input className={input} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <div className="grid gap-2 text-[15px] font-semibold">Email
            <div className="flex h-12 items-center break-all rounded-[10px] bg-[#F3F1EA] px-3.5 text-base font-normal text-[#5B6B5F]">{email}</div>
            <span className="text-sm font-normal text-[#5B6B5F]">This is how you log in.</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 border-t border-[#EEF0E6] pt-5">
            <button onClick={save} className="h-12 rounded-full bg-[#107C65] px-7 text-base font-bold text-white">Save changes</button>
            <button onClick={() => { setEditing(false); setMsg(""); load(); }} className="h-12 rounded-full border border-[#C9D6CC] px-7 text-base font-bold text-[#26332B]">Cancel</button>
            {msg && <span role="status" className="text-[15px] font-semibold text-[#B4421A]">{msg}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

const blank = { label: "Home", street: "", city: "", state: "", zip: "" };

function Addresses() {
  const { uid } = useSettings();
  const [list, setList] = useState<Addr[]>([]);
  const [ready, setReady] = useState(false);
  const [form, setForm] = useState<(typeof blank & { id?: string }) | null>(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase.from("seeker_addresses").select("id, label, street, city, state, zip, is_default").eq("user_id", uid).order("created_at");
    let rows = (data as Addr[]) ?? [];
    // There should always be exactly one default once an address exists. Repair older or half-saved data.
    if (rows.length && !rows.some((a) => a.is_default)) {
      const { error } = await supabase.from("seeker_addresses").update({ is_default: true }).eq("id", rows[0].id).eq("user_id", uid);
      if (!error) {
        rows = rows.map((a, i) => ({ ...a, is_default: i === 0 }));
        const d = rows[0];
        await supabase.from("user_private").upsert({ id: uid, street: d.street, city: d.city, state: d.state, zip: d.zip }, { onConflict: "id" });
      }
    }
    setList(rows);
    setReady(true);
  }, [uid]);

  useEffect(() => { void (async () => { await load(); })(); }, [load]);

  // Keep the older single-address record in step with the default address (Find care uses its ZIP).
  async function syncDefault() {
    const { data } = await supabase.from("seeker_addresses").select("street, city, state, zip").eq("user_id", uid).eq("is_default", true).maybeSingle();
    await supabase.from("user_private").upsert({ id: uid, street: data?.street ?? "", city: data?.city ?? "", state: data?.state ?? "", zip: data?.zip ?? "" }, { onConflict: "id" });
  }

  async function save() {
    setMsg("");
    if (!form) return;
    if (!form.street.trim() || !form.city.trim() || !form.state.trim()) return setMsg("Please fill in the street, city and state.");
    if (!/^\d{5}$/.test(form.zip.trim())) return setMsg("Please enter a 5-digit ZIP code.");
    const row = { label: form.label.trim() || "Home", street: form.street.trim(), city: form.city.trim(), state: form.state.trim().toUpperCase(), zip: form.zip.trim() };
    const res = form.id
      ? await supabase.from("seeker_addresses").update(row).eq("id", form.id).eq("user_id", uid)
      : await supabase.from("seeker_addresses").insert({ ...row, user_id: uid, is_default: list.length === 0 });
    if (res.error) return setMsg("Could not save: " + res.error.message + ".");
    await syncDefault();
    setForm(null);
    await load();
  }

  async function makeDefault(id: string) {
    setMsg("");
    await supabase.from("seeker_addresses").update({ is_default: false }).eq("user_id", uid);
    const { error } = await supabase.from("seeker_addresses").update({ is_default: true }).eq("id", id).eq("user_id", uid);
    if (error) return setMsg("Could not save: " + error.message + ".");
    await syncDefault();
    await load();
  }

  async function remove(a: Addr) {
    setMsg("");
    const { error } = await supabase.from("seeker_addresses").delete().eq("id", a.id).eq("user_id", uid);
    if (error) return setMsg("Could not remove: " + error.message + ".");
    if (a.is_default) {
      const next = list.find((x) => x.id !== a.id);
      if (next) await supabase.from("seeker_addresses").update({ is_default: true }).eq("id", next.id).eq("user_id", uid);
    }
    await syncDefault();
    await load();
  }

  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  return (
    <div className={card}>
      <h2 className="text-2xl font-bold">Addresses</h2>
      <p className="mt-1.5 text-[#5B6B5F]">Add every place you need care, like your home or a parent&apos;s home. You choose which one when you book. Your default ZIP pre-fills Find care.</p>
      {!ready ? <p className="mt-6 text-[#5B6B5F]">Loading...</p> : (
        <div className="mt-6 grid gap-4">
          {list.length === 0 && !form && <p className="text-[#5B6B5F]">No addresses yet.</p>}
          {list.map((a) => (
            <div key={a.id} className="min-w-0 rounded-xl border border-[#E3E8D8] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{a.label}</span>
                {a.is_default && <span className="rounded-full bg-[#E3F1EC] px-2.5 py-0.5 text-xs font-bold text-[#107C65]">Default</span>}
              </div>
              <p className="mt-1 break-words text-[#26332B]">{a.street}<br />{a.city}, {a.state} {a.zip}</p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[15px] font-semibold">
                <button onClick={() => { setMsg(""); setForm({ id: a.id, label: a.label, street: a.street, city: a.city, state: a.state, zip: a.zip }); }} className="text-[#107C65] underline">Edit</button>
                {!a.is_default && <button onClick={() => makeDefault(a.id)} className="text-[#107C65] underline">Make default</button>}
                <button onClick={() => remove(a)} className="text-[#B4421A] underline">Remove</button>
              </div>
            </div>
          ))}
          {form ? (
            <div className="grid gap-4 rounded-xl border border-[#C9D6CC] p-4">
              <label className="grid gap-2 text-[15px] font-semibold"><span>Name <span className="font-normal text-[#5B6B5F]">like Home or Mom&apos;s house</span></span><input className={input} value={form.label} onChange={set("label")} /></label>
              <label className="grid gap-2 text-[15px] font-semibold">Street address<input className={input} autoComplete="street-address" value={form.street} onChange={set("street")} /></label>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <label className="grid gap-2 text-[15px] font-semibold">City<input className={input} autoComplete="address-level2" value={form.city} onChange={set("city")} /></label>
                <label className="grid gap-2 text-[15px] font-semibold">State<input className={input} maxLength={2} autoComplete="address-level1" value={form.state} onChange={set("state")} /></label>
                <label className="grid gap-2 text-[15px] font-semibold">ZIP<input className={input} maxLength={5} inputMode="numeric" autoComplete="postal-code" value={form.zip} onChange={set("zip")} /></label>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button onClick={save} className="h-12 rounded-full bg-[#107C65] px-7 text-base font-bold text-white">Save address</button>
                <button onClick={() => { setForm(null); setMsg(""); }} className="h-12 rounded-full border border-[#C9D6CC] px-7 text-base font-bold text-[#26332B]">Cancel</button>
              </div>
            </div>
          ) : (
            <div>
              <button onClick={() => { setMsg(""); setForm({ ...blank, label: list.length === 0 ? "Home" : "" }); }} className="h-12 rounded-full border border-[#107C65] px-6 text-base font-bold text-[#107C65]">+ Add address</button>
            </div>
          )}
          {msg && <p role="status" className="text-[15px] font-semibold text-[#B4421A]">{msg}</p>}
        </div>
      )}
    </div>
  );
}

function Blocked() {
  const { uid } = useSettings();
  const [rows, setRows] = useState<{ id: string; name: string }[]>([]);
  const [ready, setReady] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabase.from("user_blocks").select("blocked_id").eq("blocker_id", uid);
    const ids = (data ?? []).map((x) => x.blocked_id);
    const names = new Map<string, string>();
    if (ids.length) {
      const [{ data: a }, { data: b }] = await Promise.all([
        supabase.from("provider_profiles").select("id, display_name").in("id", ids),
        supabase.from("profiles").select("id, full_name").in("id", ids),
      ]);
      (b ?? []).forEach((x) => x.full_name && names.set(x.id, x.full_name));
      (a ?? []).forEach((x) => names.set(x.id, x.display_name));
    }
    setRows(ids.map((id) => ({ id, name: names.get(id) ?? "Someone you blocked" })));
    setReady(true);
  }, [uid]);
  useEffect(() => { void (async () => { await load(); })(); }, [load]);
  async function unblock(id: string) {
    await supabase.from("user_blocks").delete().eq("blocker_id", uid).eq("blocked_id", id);
    await load();
  }
  if (!ready || rows.length === 0) return null;
  return (
    <div className={card}>
      <h2 className="text-2xl font-bold">Blocked people</h2>
      <p className="mt-1.5 text-[#5B6B5F]">They can&apos;t message you or send new booking requests.</p>
      <div className="mt-5 grid gap-3">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E3E8D8] p-4">
            <span className="min-w-0 break-words font-semibold">{r.name}</span>
            <button onClick={() => unblock(r.id)} className="shrink-0 text-[15px] font-semibold text-[#107C65] underline">Unblock</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="grid gap-1">
      <span className="text-sm font-semibold text-[#5B6B5F]">{label}</span>
      <span className="whitespace-pre-line break-words text-base">{value || <span className="text-[#8A968C]">Not added</span>}</span>
      {note && <span className="text-sm text-[#5B6B5F]">{note}</span>}
    </div>
  );
}
