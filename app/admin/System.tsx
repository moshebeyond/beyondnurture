"use client";

import { useEffect, useState } from "react";
import { Btn, Card, Chip, Loading, Stat, Table, adminApi, cents, day, field, useAdminData, usd, when } from "./ui";
import { SERVICES, type Service } from "@/lib/supabase";

type Props = { hide: boolean; toast: (m: string) => void; go: (t: string) => void };

type Ov = {
  totals: Record<string, number | null>;
  bookingsByStatus: Record<string, number>; listingsByService: Record<string, number>;
  series: { date: string; bookings: number; gmv: number }[];
  recentBookings: { id: string; customer?: string; provider?: string; service: string; status: string; amount_cents: number | null; created_at: string; hours: number }[];
  newSignups: { id: string; full_name: string; email?: string; created_at: string }[];
};

function Bars({ data, pick, color, fmt }: { data: { date: string }[]; pick: (d: never) => number; color: string; fmt: (n: number) => string }) {
  const vals = data.map((d) => pick(d as never));
  const max = Math.max(1, ...vals);
  return (
    <div>
      <div className="flex h-36 items-end gap-[3px]" role="img" aria-label="Last 30 days">
        {vals.map((v, i) => (
          <div key={i} title={`${data[i].date}: ${fmt(v)}`} className="flex-1 rounded-t" style={{ height: `${Math.max(2, (v / max) * 100)}%`, background: color, opacity: v ? 1 : 0.25 }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-[#5B6B5F]"><span>{day(data[0]?.date)}</span><span>Peak {fmt(max)}</span><span>Today</span></div>
    </div>
  );
}

export function Overview({ hide, go }: Props) {
  const { data, error, loading } = useAdminData<Ov>("overview", { hideSamples: hide });
  const t = data?.totals;
  return (
    <div className="grid gap-5">
      <h1 className="font-display text-4xl">Overview</h1>
      <Loading error={error} loading={loading && !data} />
      {data && t && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Caregivers awaiting approval" value={t.pendingCaregivers} tone={t.pendingCaregivers ? "warn" : undefined} onClick={() => go("caregivers")} />
            <Stat label="Sticker orders to fulfil" value={t.stickersPending} tone={t.stickersPending ? "warn" : undefined} onClick={() => go("stickers")} />
            <Stat label="Contact messages" value={t.contact} onClick={() => go("inbox")} />
            <Stat label="Caregivers without ID check" value={t.unverifiedCaregivers} onClick={() => go("caregivers")} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Total bookings" value={t.bookings} onClick={() => go("bookings")} />
            <Stat label="Money processed" value={usd(Number(t.gmv))} sub="paid + released" />
            <Stat label="Platform fees earned" value={usd(Number(t.fees))} />
            <Stat label="Average rating" value={t.avgRating ? `★ ${t.avgRating}` : "—"} sub={`${t.reviews} reviews`} onClick={() => go("reviews")} />
            <Stat label="Customers (all accounts)" value={t.customers} onClick={() => go("customers")} />
            <Stat label="Caregivers" value={t.caregivers} sub={`${t.approvedCaregivers} approved · ${t.suspendedCaregivers} suspended`} onClick={() => go("caregivers")} />
            <Stat label="Listings" value={t.listings} />
            <Stat label="Waitlist" value={t.waitlist} onClick={() => go("inbox")} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Bookings per day (30 days)"><Bars data={data.series} pick={(d: { bookings: number }) => d.bookings} color="#107C65" fmt={(n) => String(n)} /></Card>
            <Card title="Money processed per day (30 days)"><Bars data={data.series} pick={(d: { gmv: number }) => d.gmv} color="#E0662F" fmt={(n) => usd(n)} /></Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Bookings by status">
              {Object.entries(data.bookingsByStatus).map(([k, v]) => <p key={k} className="flex justify-between py-1"><Chip>{k}</Chip><b>{v}</b></p>)}
              {Object.keys(data.bookingsByStatus).length === 0 && <p className="text-[#5B6B5F]">No bookings yet.</p>}
            </Card>
            <Card title="Listings by service">
              {Object.entries(data.listingsByService).map(([k, v]) => <p key={k} className="flex justify-between py-1"><span>{SERVICES[k as Service] ?? k}</span><b>{v}</b></p>)}
            </Card>
            <Card title="Newest accounts">
              {data.newSignups.map((s) => <p key={s.id} className="py-1 text-sm"><b>{s.full_name}</b> <span className="text-[#5B6B5F]">{s.email} · {day(s.created_at)}</span></p>)}
            </Card>
          </div>
          <Card title="Latest bookings" right={<Btn small onClick={() => go("bookings")}>See all</Btn>}>
            {data.recentBookings.map((b) => (
              <p key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF0E6] py-2 first:border-0 text-sm">
                <span><b>{b.customer}</b> → {b.provider} · {SERVICES[b.service as Service] ?? b.service} · {b.hours} hr</span>
                <span className="flex items-center gap-2"><Chip>{b.status}</Chip><b>{cents(b.amount_cents)}</b><span className="text-[#5B6B5F]">{when(b.created_at)}</span></span>
              </p>
            ))}
            {data.recentBookings.length === 0 && <p className="text-[#5B6B5F]">No bookings yet.</p>}
          </Card>
        </>
      )}
    </div>
  );
}

type AfRow = { id?: string; provider_id: string; code: string; name?: string; referrals: number; earned: number; unpaid: number };
export function Affiliates({ hide, toast }: Props) {
  const { data, error, loading, reload } = useAdminData<{ rows: AfRow[] }>("affiliates", { hideSamples: hide });
  return (
    <div>
      <h1 className="font-display mb-2 text-4xl">Affiliates</h1>
      <p className="mb-4 text-[#5B6B5F]">Every caregiver gets a referral link and earns 20% of our fee on bookings from people they refer. Mark commissions paid after you pay them.</p>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <Table<AfRow>
          rows={data.rows.map((r) => ({ ...r, id: r.provider_id }))}
          searchText={(r) => `${r.name} ${r.code}`}
          filters={[{ label: "Owed money", test: (r) => r.unpaid > 0 }, { label: "Has referrals", test: (r) => r.referrals > 0 }]}
          cols={[
            { key: "name", label: "Caregiver" }, { key: "code", label: "Code" }, { key: "referrals", label: "Referrals" },
            { key: "earned", label: "Earned", render: (r) => usd(r.earned) }, { key: "unpaid", label: "Unpaid", render: (r) => <b>{usd(r.unpaid)}</b> },
            { key: "x", label: "", render: (r) => r.unpaid > 0 ? <Btn small tone="main" onClick={async () => { if (!confirm(`Mark ${usd(r.unpaid)} as paid to ${r.name}?`)) return; const x = await adminApi("pay_commissions", { id: r.provider_id }); toast(x.ok ? "Marked paid." : x.data.error ?? "Failed"); reload(); }}>Mark paid</Btn> : null },
          ]}
        />
      )}
    </div>
  );
}

export function SettingsTab({ toast }: Props) {
  const { data, error, loading, reload } = useAdminData<{ settings: Record<string, number> }>("get_settings");
  const [v, setV] = useState<Record<string, string>>({});
  useEffect(() => { if (data) setV(Object.fromEntries(Object.entries(data.settings).map(([k, x]) => [k, String(x)]))); }, [data]);
  const rows: [string, string, string][] = [
    ["platform_fee_pct", "Platform fee (%)", "Taken from every booking. Caregivers get the rest."],
    ["tax_rate_pct", "Tax rate (%)", "Added on top of bookings. Keep 0 until your accountant says otherwise."],
    ["new_seeker_hold_hours", "New-customer hold (hours)", "Extra wait before paying a caregiver for a customer's first completed job."],
    ["auto_release_hours", "Auto-release (hours)", "Caregiver is paid this long after the job ends if the customer doesn't mark it complete."],
  ];
  return (
    <div className="max-w-2xl">
      <h1 className="font-display mb-4 text-4xl">Platform settings</h1>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <Card>
          <div className="grid gap-4">
            {rows.map(([k, label, help]) => (
              <label key={k} className="grid gap-1 font-semibold">{label}
                <input className={field} inputMode="decimal" value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
                <span className="text-sm font-normal text-[#5B6B5F]">{help}</span>
              </label>
            ))}
            <p className="rounded-lg bg-[#FCEBCB] p-3 text-sm">Changes apply to new bookings only. Existing bookings keep the numbers they were created with.</p>
            <Btn tone="main" onClick={async () => { const r = await adminApi("save_settings", { settings: v }); toast(r.ok ? "Settings saved." : r.data.error ?? "Failed"); if (r.ok) reload(); }}>Save settings</Btn>
          </div>
        </Card>
      )}
    </div>
  );
}

export function AdminsTab({ toast }: Props) {
  const { data, error, loading, reload } = useAdminData<{ rows: { user_id: string; email: string; created_at: string }[]; me: string }>("admins");
  const [email, setEmail] = useState("");
  return (
    <div className="max-w-2xl">
      <h1 className="font-display mb-4 text-4xl">Admins</h1>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <div className="grid gap-4">
          <Card title="People with admin access">
            {data.rows.map((a) => (
              <p key={a.user_id} className="flex items-center justify-between gap-2 border-t border-[#EEF0E6] py-2 first:border-0">
                <span><b>{a.email}</b> <span className="text-sm text-[#5B6B5F]">since {day(a.created_at)}</span>{a.user_id === data.me && <Chip tone="blue"> you</Chip>}</span>
                {a.user_id !== data.me && <Btn small tone="danger" onClick={async () => { if (!confirm(`Remove admin access for ${a.email}?`)) return; const r = await adminApi("remove_admin", { id: a.user_id }); toast(r.ok ? "Removed." : r.data.error ?? "Failed"); reload(); }}>Remove</Btn>}
              </p>
            ))}
          </Card>
          <Card title="Add an admin">
            <p className="mb-2 text-sm text-[#5B6B5F]">They must already have an account. Admins can see every user, booking and message and can refund payments.</p>
            <div className="flex gap-2"><input className={field} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="their@email.com" /><Btn tone="main" onClick={async () => { const r = await adminApi("add_admin", { email }); toast(r.ok ? "Admin added." : r.data.error ?? "Failed"); if (r.ok) { setEmail(""); reload(); } }}>Add</Btn></div>
          </Card>
        </div>
      )}
    </div>
  );
}

export function AuditTab() {
  const { data, error, loading } = useAdminData<{ rows: { id: string; admin_email: string; action: string; target: string; detail: unknown; created_at: string }[] }>("audit");
  return (
    <div>
      <h1 className="font-display mb-4 text-4xl">Audit log</h1>
      <p className="mb-3 text-[#5B6B5F]">Every change an admin makes, newest first.</p>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <Table
          rows={data.rows}
          searchText={(r) => `${r.admin_email} ${r.action} ${r.target}`}
          cols={[
            { key: "created_at", label: "When", render: (r) => when(r.created_at) }, { key: "admin_email", label: "Admin" }, { key: "action", label: "Action", render: (r) => <Chip tone="blue">{r.action}</Chip> },
            { key: "target", label: "Target", render: (r) => <span className="break-all text-xs">{r.target}</span> }, { key: "detail", label: "Details", render: (r) => <code className="break-all text-xs">{r.detail ? JSON.stringify(r.detail) : ""}</code> },
          ]}
        />
      )}
    </div>
  );
}

export function ToolsTab({ toast }: Props) {
  const { data, reload } = useAdminData<{ count: number }>("sample_count");
  const [conf, setConf] = useState("");
  return (
    <div className="max-w-2xl">
      <h1 className="font-display mb-4 text-4xl">Data tools</h1>
      <Card title="Sample data">
        <p>There are <b>{data?.count ?? "…"}</b> fake caregivers (marked &quot;(sample)&quot;) with listings and reviews, used to show how the site looks. Delete them all before you launch.</p>
        <p className="mt-2 text-sm text-[#5B6B5F]">This removes their accounts, listings, availability, bookings and reviews. Real accounts are not touched. It can&apos;t be undone.</p>
        <div className="mt-3 flex gap-2">
          <input className={field} value={conf} onChange={(e) => setConf(e.target.value)} placeholder="Type DELETE SAMPLES" />
          <Btn tone="danger" disabled={conf !== "DELETE SAMPLES" || !data?.count} onClick={async () => { const r = await adminApi("delete_samples", { confirm: conf }); toast(r.ok ? "Sample data deleted." : r.data.error ?? "Failed"); setConf(""); reload(); }}>Delete all sample data</Btn>
        </div>
      </Card>
    </div>
  );
}
