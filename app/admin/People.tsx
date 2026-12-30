"use client";

import { useState } from "react";
import { Btn, Card, Chip, Drawer, KV, Loading, Table, adminApi, cents, day, field, useAdminData, usd, when } from "./ui";
import { SERVICES, type Service } from "@/lib/supabase";

type Props = { hide: boolean; toast: (m: string) => void; go: (t: string) => void };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const svc = (s: string) => SERVICES[s as Service] ?? s;

function Notes({ id, notes, reload, toast }: { id: string; notes: { id: string; note: string; admin_email: string; created_at: string }[]; reload: () => void; toast: (m: string) => void }) {
  const [t, setT] = useState("");
  return (
    <Card title="Private admin notes">
      <div className="flex gap-2">
        <input className={field} value={t} onChange={(e) => setT(e.target.value)} placeholder="Add a note only admins can see" />
        <Btn tone="main" onClick={async () => { const r = await adminApi("add_note", { id, note: t }); if (r.ok) { setT(""); reload(); } else toast(r.data.error ?? "Failed"); }}>Add</Btn>
      </div>
      <ul className="mt-3 grid gap-2">
        {notes.map((n) => (
          <li key={n.id} className="rounded-lg bg-[#F4F7F4] p-3 text-sm">
            <p>{n.note}</p>
            <p className="mt-1 flex justify-between text-xs text-[#5B6B5F]"><span>{n.admin_email} · {when(n.created_at)}</span><button className="underline" onClick={async () => { await adminApi("delete_note", { id: n.id }); reload(); }}>Delete</button></p>
          </li>
        ))}
        {notes.length === 0 && <li className="text-sm text-[#5B6B5F]">No notes.</li>}
      </ul>
    </Card>
  );
}

type CgRow = { id: string; display_name: string; account_name?: string; city: string | null; status: string; id_verified: boolean; background_status: string; photo_url: string | null; created_at: string; email: string; banned: boolean; last_sign_in: string | null; listings: { service: string; hourly_rate: number }[]; payouts: boolean; reviews: number; rating: number | null; sample: boolean };

export function Caregivers({ hide, toast }: Props) {
  const { data, error, loading, reload } = useAdminData<{ rows: CgRow[] }>("caregivers", { hideSamples: hide });
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div>
      <h1 className="font-display mb-4 text-4xl">Caregivers</h1>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <Table<CgRow>
          rows={data.rows}
          onRow={(r) => setOpen(r.id)}
          searchText={(r) => `${r.display_name} ${r.account_name} ${r.email} ${r.city} ${r.listings.map((l) => svc(l.service)).join(" ")}`}
          filters={[
            { label: "Pending", test: (r) => r.status === "pending" },
            { label: "Approved", test: (r) => r.status === "approved" },
            { label: "Suspended", test: (r) => r.status === "suspended" },
            { label: "ID not verified", test: (r) => !r.id_verified },
            { label: "No payouts", test: (r) => !r.payouts },
          ]}
          cols={[
            { key: "display_name", label: "Name", render: (r) => <div><b>{r.display_name}</b><div className="text-xs text-[#5B6B5F]">{r.email}</div></div> },
            { key: "status", label: "Status", render: (r) => <div className="grid gap-1"><Chip>{r.status}</Chip>{r.banned && <Chip tone="red">blocked</Chip>}</div> },
            { key: "id_verified", label: "ID", value: (r) => (r.id_verified ? 1 : 0), render: (r) => <Chip tone={r.id_verified ? "green" : "amber"}>{r.id_verified ? "verified" : "not yet"}</Chip> },
            { key: "payouts", label: "Payouts", value: (r) => (r.payouts ? 1 : 0), render: (r) => <Chip tone={r.payouts ? "green" : "gray"}>{r.payouts ? "ready" : "not set"}</Chip> },
            { key: "listings", label: "Services", value: (r) => r.listings.length, render: (r) => r.listings.map((l) => `${svc(l.service)} $${l.hourly_rate}`).join(", ") },
            { key: "city", label: "City" },
            { key: "rating", label: "Rating", value: (r) => r.rating ?? 0, render: (r) => (r.rating ? `★ ${r.rating} (${r.reviews})` : "New") },
            { key: "created_at", label: "Joined", render: (r) => day(r.created_at) },
          ]}
        />
      )}
      {open && <CaregiverDrawer id={open} onClose={() => { setOpen(null); reload(); }} toast={toast} />}
    </div>
  );
}

type CgDetail = {
  profile: { id: string; display_name: string; city: string | null; status: string; id_verified: boolean; background_status: string; cancel_hours: number; created_at: string; zip: string | null; photo_url: string | null; bg_fee_waived?: boolean; bg_sub_id?: string | null; bg_paid_at?: string | null };
  listings: { id: string; service: string; hourly_rate: number; bio: string | null; min_hours: number; travel_radius_miles: number }[];
  availability: { weekday: number; start_time: string; end_time: string; listing_id: string | null }[];
  bookings: { id: string; starts_at: string; hours: number; status: string; payment_status: string; amount_cents: number | null; service: string }[];
  reviews: { id: string; rating: number; comment: string | null; created_at: string }[];
  notes: { id: string; note: string; admin_email: string; created_at: string }[];
  private: { phone: string | null; street: string | null; city: string | null; state: string | null; zip: string | null } | null;
  stripe: { card_last4: string | null; payouts_enabled: boolean; details_submitted: boolean; connect_account_id: string | null; stripe_customer_id: string | null } | null;
  affiliate: { code: string } | null;
  email: string; banned: boolean; last_sign_in: string | null; created: string;
};

function CaregiverDrawer({ id, onClose, toast }: { id: string; onClose: () => void; toast: (m: string) => void }) {
  const { data, error, loading, reload } = useAdminData<CgDetail>("caregiver_detail", { id });
  const [name, setName] = useState<string | null>(null);
  const act = async (action: string, p: Record<string, unknown>, msg = "Saved") => {
    const r = await adminApi(action, { id, ...p });
    toast(r.ok ? msg : r.data.error ?? "Failed");
    if (r.ok) reload();
  };
  const d = data;
  return (
    <Drawer title={d?.profile.display_name ?? "Caregiver"} onClose={onClose}>
      <Loading error={error} loading={loading && !d} />
      {d && (
        <div className="grid gap-4">
          <Card title="Account" right={<div className="flex gap-1"><Chip>{d.profile.status}</Chip>{d.banned && <Chip tone="red">blocked</Chip>}</div>}>
            <KV rows={[
              ["Email", d.email], ["Phone", d.private?.phone], ["Address", d.private ? `${d.private.street ?? ""}, ${d.private.city ?? ""} ${d.private.state ?? ""} ${d.private.zip ?? ""}` : "—"],
              ["Joined", when(d.created)], ["Last sign in", when(d.last_sign_in)], ["Free cancellation", `${d.profile.cancel_hours} hours`], ["Referral code", d.affiliate?.code ?? "—"],
              ["Stripe customer", d.stripe?.stripe_customer_id], ["Stripe payout account", d.stripe?.connect_account_id], ["Payouts", d.stripe?.payouts_enabled ? "Enabled" : "Not enabled"],
            ]} />
            <div className="mt-4 flex flex-wrap gap-2">
              {d.profile.status !== "approved" && <Btn tone="main" onClick={() => act("set_caregiver", { status: "approved" }, "Approved. They are now visible to customers.")}>Approve</Btn>}
              {d.profile.status !== "pending" && <Btn onClick={() => act("set_caregiver", { status: "pending" }, "Moved back to pending.")}>Set to pending</Btn>}
              {d.profile.status !== "suspended" && <Btn tone="danger" onClick={() => confirm("Suspend this caregiver? They disappear from search.") && act("set_caregiver", { status: "suspended" }, "Suspended.")}>Suspend</Btn>}
              <Btn onClick={() => act("set_caregiver", { id_verified: !d.profile.id_verified }, d.profile.id_verified ? "ID mark removed." : "Marked ID verified.")}>{d.profile.id_verified ? "Remove ID verified" : "Mark ID verified"}</Btn>
              <Btn tone={d.banned ? "main" : "danger"} onClick={() => confirm(d.banned ? "Unblock this account?" : "Block this account from logging in?") && act("ban_user", { banned: !d.banned }, d.banned ? "Unblocked." : "Blocked.")}>{d.banned ? "Unblock login" : "Block login"}</Btn>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
              <input className={field} value={name ?? d.profile.display_name} onChange={(e) => setName(e.target.value)} aria-label="Display name" />
              <Btn onClick={() => act("set_caregiver", { display_name: name ?? d.profile.display_name })}>Rename</Btn>
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm font-semibold">Background check
              <select className="rounded-lg border border-[#BFD3C7] bg-white px-2 py-1.5 font-normal" value={d.profile.background_status} onChange={(e) => act("set_caregiver", { background_status: e.target.value })}>
                {["not_started", "invitation_sent", "pending", "clear", "review", "not_eligible"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
              </select>
            </label>
            <label className="mt-3 flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[#107C65]" checked={!!d.profile.bg_fee_waived} onChange={(e) => act("set_caregiver", { bg_fee_waived: e.target.checked }, e.target.checked ? (d.profile.bg_sub_id ? "Fee waived. Their $3.99 monthly was cancelled. If they already paid the $19.99, refund it in Stripe." : "Fee waived. They can start their check for free.") : "Fee waiver removed.")} />
              <span><b>Waive the background-check fee</b><br /><span className="text-[#5B6B5F]">No $19.99 and no $3.99 monthly. They tap the same button, and the check starts without payment. Checkr still bills Nurtche for the check.</span></span>
            </label>
          </Card>

          <BackgroundCheck id={id} toast={toast} onChanged={reload} />

          <Card title={`Listings (${d.listings.length})`}>
            <div className="grid gap-3">
              {d.listings.map((l) => <ListingEdit key={l.id} l={l} reload={reload} toast={toast} />)}
              {d.listings.length === 0 && <p className="text-[#5B6B5F]">No listings.</p>}
            </div>
          </Card>

          <Card title="Availability">
            {d.availability.length === 0 ? <p className="text-[#5B6B5F]">No hours set.</p> : (
              <ul className="grid gap-1 text-sm">
                {d.availability.map((a, i) => (<li key={i}>{DAYS[a.weekday]} {a.start_time.slice(0, 5)}–{a.end_time.slice(0, 5)} <span className="text-[#5B6B5F]">· {a.listing_id ? svc(d.listings.find((l) => l.id === a.listing_id)?.service ?? "") : "all services"}</span></li>))}
              </ul>
            )}
          </Card>

          <Card title={`Bookings (${d.bookings.length})`}>
            <ul className="grid gap-2 text-sm">
              {d.bookings.map((b) => (<li key={b.id} className="flex flex-wrap items-center justify-between gap-2"><span>{when(b.starts_at)} · {svc(b.service)} · {b.hours} hr</span><span className="flex gap-1"><Chip>{b.status}</Chip><Chip>{b.payment_status}</Chip><b>{cents(b.amount_cents)}</b></span></li>))}
              {d.bookings.length === 0 && <li className="text-[#5B6B5F]">No bookings.</li>}
            </ul>
          </Card>

          <Card title={`Reviews (${d.reviews.length})`}>
            <ul className="grid gap-2 text-sm">
              {d.reviews.map((r) => (<li key={r.id} className="rounded-lg bg-[#F4F7F4] p-3"><div className="flex justify-between"><span className="text-[#E0A21F]">{"★".repeat(r.rating)}</span><span className="text-xs text-[#5B6B5F]">{day(r.created_at)}</span></div><p>{r.comment}</p><button className="mt-1 text-xs font-semibold text-[#B4421A] underline" onClick={async () => { if (!confirm("Delete this review?")) return; await adminApi("delete_review", { id: r.id, kind: "caregiver" }); reload(); }}>Delete review</button></li>))}
              {d.reviews.length === 0 && <li className="text-[#5B6B5F]">No reviews.</li>}
            </ul>
          </Card>
          <Notes id={id} notes={d.notes} reload={reload} toast={toast} />
        </div>
      )}
    </Drawer>
  );
}

function ListingEdit({ l, reload, toast }: { l: CgDetail["listings"][number]; reload: () => void; toast: (m: string) => void }) {
  const [rate, setRate] = useState(String(l.hourly_rate));
  const [bio, setBio] = useState(l.bio ?? "");
  const [miles, setMiles] = useState(String(l.travel_radius_miles));
  const [min, setMin] = useState(String(l.min_hours));
  return (
    <div className="rounded-xl border border-[#D5DFD6] p-3">
      <p className="font-bold">{svc(l.service)}</p>
      <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
        <label>Rate $/hr<input className={field} value={rate} onChange={(e) => setRate(e.target.value)} /></label>
        <label>Min hours<input className={field} value={min} onChange={(e) => setMin(e.target.value)} /></label>
        <label>Miles<input className={field} value={miles} onChange={(e) => setMiles(e.target.value)} /></label>
      </div>
      <textarea className={`${field} mt-2`} rows={2} value={bio} onChange={(e) => setBio(e.target.value)} />
      <div className="mt-2 flex gap-2">
        <Btn small tone="main" onClick={async () => { const r = await adminApi("set_listing", { id: l.id, hourly_rate: rate, min_hours: min, travel_radius_miles: miles, bio }); toast(r.ok ? "Listing saved." : r.data.error ?? "Failed"); if (r.ok) reload(); }}>Save</Btn>
        <Btn small tone="danger" onClick={async () => { if (!confirm("Delete this listing?")) return; const r = await adminApi("delete_listing", { id: l.id }); toast(r.ok ? "Listing deleted." : r.data.error ?? "Failed"); if (r.ok) reload(); }}>Delete</Btn>
      </div>
    </div>
  );
}

type CuRow = { id: string; full_name: string; email: string; city: string | null; created_at: string; banned: boolean; last_sign_in: string | null; bookings: number; spent: number; card: string | null; caregiver: boolean; sample: boolean };

export function Customers({ hide, toast }: Props) {
  const { data, error, loading, reload } = useAdminData<{ rows: CuRow[] }>("customers", { hideSamples: hide });
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div>
      <h1 className="font-display mb-4 text-4xl">Customers</h1>
      <p className="mb-3 text-[#5B6B5F]">Every account on the site. Caregivers are also customers.</p>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <Table<CuRow>
          rows={data.rows}
          onRow={(r) => setOpen(r.id)}
          searchText={(r) => `${r.full_name} ${r.email} ${r.city}`}
          filters={[
            { label: "Has booked", test: (r) => r.bookings > 0 },
            { label: "No card", test: (r) => !r.card },
            { label: "Blocked", test: (r) => r.banned },
            { label: "Also caregivers", test: (r) => r.caregiver },
          ]}
          cols={[
            { key: "full_name", label: "Name", render: (r) => <div><b>{r.full_name}</b><div className="text-xs text-[#5B6B5F]">{r.email}</div></div> },
            { key: "city", label: "City" },
            { key: "bookings", label: "Bookings" },
            { key: "spent", label: "Spent", render: (r) => usd(r.spent) },
            { key: "card", label: "Card", render: (r) => (r.card ? `•••• ${r.card}` : <span className="text-[#5B6B5F]">none</span>) },
            { key: "banned", label: "", render: (r) => (r.banned ? <Chip tone="red">blocked</Chip> : r.caregiver ? <Chip tone="blue">caregiver</Chip> : null) },
            { key: "last_sign_in", label: "Last seen", render: (r) => day(r.last_sign_in) },
            { key: "created_at", label: "Joined", render: (r) => day(r.created_at) },
          ]}
        />
      )}
      {open && <CustomerDrawer id={open} onClose={() => { setOpen(null); reload(); }} toast={toast} />}
    </div>
  );
}

type CuDetail = {
  profile: { full_name: string; city: string | null; role: string; phone: string | null };
  private: { phone: string | null; street: string | null; city: string | null; state: string | null; zip: string | null } | null;
  bookings: { id: string; starts_at: string; hours: number; status: string; payment_status: string; amount_cents: number | null; service: string }[];
  reviews: { id: string; rating: number; comment: string | null; created_at: string }[];
  seekerReviews: { id: string; rating: number; comment: string | null; created_at: string }[];
  notes: { id: string; note: string; admin_email: string; created_at: string }[];
  stripe: { card_brand: string | null; card_last4: string | null; stripe_customer_id: string | null } | null;
  email: string; banned: boolean; last_sign_in: string | null; created: string;
};

function CustomerDrawer({ id, onClose, toast }: { id: string; onClose: () => void; toast: (m: string) => void }) {
  const { data: d, error, loading, reload } = useAdminData<CuDetail>("customer_detail", { id });
  return (
    <Drawer title={d?.profile.full_name ?? "Customer"} onClose={onClose}>
      <Loading error={error} loading={loading && !d} />
      {d && (
        <div className="grid gap-4">
          <Card title="Account" right={d.banned ? <Chip tone="red">blocked</Chip> : undefined}>
            <KV rows={[
              ["Email", d.email], ["Phone", d.private?.phone], ["Address", d.private ? `${d.private.street ?? ""}, ${d.private.city ?? ""} ${d.private.state ?? ""} ${d.private.zip ?? ""}` : "—"],
              ["Joined", when(d.created)], ["Last sign in", when(d.last_sign_in)], ["Card on file", d.stripe?.card_last4 ? `${d.stripe.card_brand} •••• ${d.stripe.card_last4}` : "None"], ["Stripe customer", d.stripe?.stripe_customer_id],
            ]} />
            <div className="mt-4 flex gap-2">
              <Btn tone={d.banned ? "main" : "danger"} onClick={async () => { if (!confirm(d.banned ? "Unblock this account?" : "Block this account from logging in?")) return; const r = await adminApi("ban_user", { id, banned: !d.banned }); toast(r.ok ? "Done." : r.data.error ?? "Failed"); if (r.ok) reload(); }}>{d.banned ? "Unblock login" : "Block login"}</Btn>
            </div>
          </Card>
          <Card title={`Bookings (${d.bookings.length})`}>
            <ul className="grid gap-2 text-sm">
              {d.bookings.map((b) => (<li key={b.id} className="flex flex-wrap items-center justify-between gap-2"><span>{when(b.starts_at)} · {svc(b.service)} · {b.hours} hr</span><span className="flex gap-1"><Chip>{b.status}</Chip><Chip>{b.payment_status}</Chip><b>{cents(b.amount_cents)}</b></span></li>))}
              {d.bookings.length === 0 && <li className="text-[#5B6B5F]">No bookings.</li>}
            </ul>
          </Card>
          <Card title={`Reviews written (${d.reviews.length})`}>
            {d.reviews.map((r) => <p key={r.id} className="mb-2 text-sm"><span className="text-[#E0A21F]">{"★".repeat(r.rating)}</span> {r.comment}</p>)}
            {d.reviews.length === 0 && <p className="text-sm text-[#5B6B5F]">None.</p>}
          </Card>
          <Card title={`Reviews received from caregivers (${d.seekerReviews.length})`}>
            {d.seekerReviews.map((r) => <p key={r.id} className="mb-2 text-sm"><span className="text-[#E0A21F]">{"★".repeat(r.rating)}</span> {r.comment}</p>)}
            {d.seekerReviews.length === 0 && <p className="text-sm text-[#5B6B5F]">None.</p>}
          </Card>
          <Notes id={id} notes={d.notes} reload={reload} toast={toast} />
        </div>
      )}
    </Drawer>
  );
}


type Check = { id: string; package: string | null; node: string | null; work_state: string | null; status: string; result: string | null; assessment: string | null; adjudication: string | null; includes_canceled: boolean; report_status: string | null; invitation_url: string | null; report_url: string | null; eta: string | null; created_at: string; updated_at: string };
const STATUS_LABEL: Record<string, string> = { invitation_sent: "Invitation sent", pending: "Pending", clear: "Clear", review: "Needs review", pre_adverse_action: "Pre-adverse action", not_eligible: "Not eligible", disputed: "Disputed", canceled: "Canceled", suspended: "Suspended" };

function BackgroundCheck({ id, toast, onChanged }: { id: string; toast: (m: string) => void; onChanged: () => void }) {
  const opts = useAdminData<{ configured: boolean; nodes: { custom_id: string; name: string; packages?: string[] }[]; packages: { slug: string; name: string }[]; defaultPackage: string }>("checkr_options", {});
  const list = useAdminData<{ checks: Check[] }>("checkr_checks", { id });
  const [pkg, setPkg] = useState("");
  const [node, setNode] = useState("");
  const [state, setState] = useState("");
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const o = opts.data;
  // Packages assigned to the chosen node are the only ones offered; with no node (or none assigned) every package is listed.
  const chosen = o?.nodes.find((n) => n.custom_id === node);
  const pkgs = (o?.packages ?? []).filter((p) => !chosen?.packages?.length || chosen.packages.includes(p.slug));
  const start = async () => {
    setBusy(true);
    const r = await adminApi("checkr_start", { id, package: pkg || o?.defaultPackage, node, state, city });
    setBusy(false);
    toast(r.ok ? "Invitation sent. Checkr emailed the caregiver." : r.data.error ?? "Failed");
    if (r.ok) { list.reload(); onChanged(); }
  };
  return (
    <Card title="Background check (Checkr)">
      {!o?.configured ? <p className="text-[#5B6B5F]">Not connected yet. Add CHECKR_API_KEY in Vercel.</p> : (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            {o.nodes.length > 0 && (
              <label className="grid gap-1 text-sm font-semibold">Node
                <select className={field} value={node} onChange={(e) => { setNode(e.target.value); setPkg(""); }}>
                  <option value="">None</option>
                  {o.nodes.map((n) => <option key={n.custom_id} value={n.custom_id}>{n.name}</option>)}
                </select>
              </label>
            )}
            <label className="grid gap-1 text-sm font-semibold">Package
              <select className={field} value={pkg || o.defaultPackage} onChange={(e) => setPkg(e.target.value)}>
                {pkgs.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold">Work state (2 letters)
              <input className={field} maxLength={2} value={state} onChange={(e) => setState(e.target.value.toUpperCase())} placeholder="NY" />
            </label>
            <label className="grid gap-1 text-sm font-semibold">Work city (optional)
              <input className={field} value={city} onChange={(e) => setCity(e.target.value)} />
            </label>
          </div>
          <div className="mt-3"><Btn tone="main" onClick={start}>{busy ? "Sending…" : "Send background check invitation"}</Btn></div>
        </>
      )}
      <div className="mt-4 grid gap-2">
        {(list.data?.checks ?? []).map((c) => (
          <div key={c.id} className="rounded-xl border border-[#D9DFCB] p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={c.status === "clear" ? "green" : undefined}>{STATUS_LABEL[c.status] ?? c.status}</Chip>
              {c.status === "review" && <Chip tone="red">Needs your review in Checkr</Chip>}
              {c.result && <Chip tone={c.result === "clear" ? "green" : "red"}>Result: {c.result}</Chip>}
              {c.assessment && <Chip>Assess: {c.assessment}</Chip>}
              {c.adjudication && <Chip>Adjudication: {c.adjudication.replace(/_/g, " ")}</Chip>}
              {c.includes_canceled && <Chip tone="red">Some screenings were canceled</Chip>}
              <span className="text-[#5B6B5F]">{c.package ?? "—"} · {c.work_state ?? "—"} · {when(c.updated_at)}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-3">
              {c.eta && <span className="text-[#5B6B5F]">ETA {when(c.eta)}</span>}
              {c.report_url && <a className="font-semibold text-[#107C65] underline" href={c.report_url} target="_blank" rel="noreferrer">Open full report in Checkr</a>}
              {c.status === "invitation_sent" && c.invitation_url && <a className="font-semibold text-[#107C65] underline" href={c.invitation_url} target="_blank" rel="noreferrer">Invitation link</a>}
            </div>
          </div>
        ))}
        {list.data && list.data.checks.length === 0 && <p className="text-[#5B6B5F]">No checks yet.</p>}
      </div>
    </Card>
  );
}
