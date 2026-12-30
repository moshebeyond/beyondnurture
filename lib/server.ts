import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "sk_missing");

export const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? "missing",
  { auth: { persistSession: false, autoRefreshToken: false } },
);

export function siteOrigin(req: Request) {
  const o = req.headers.get("origin");
  if (o && /^https:\/\/([a-z0-9-]+\.)*(beyondnurture\.com|nurtche\.com|vercel\.app)$/.test(o)) return o;
  if (o && /^http:\/\/localhost:\d+$/.test(o)) return o;
  return "https://nurtche.com";
}

export async function getUser(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data.user ?? null;
}

// Agents work under an agency: the agency receives their payouts and sets their fee. Plain caregivers are their own payee.
export async function payoutOwner(providerId: string): Promise<string> {
  const { data } = await admin.from("provider_profiles").select("agency_id").eq("id", providerId).maybeSingle();
  return (data?.agency_id as string | null) ?? providerId;
}
export async function feePctFor(providerId: string, defaultPct: number): Promise<number> {
  const { data: p } = await admin.from("provider_profiles").select("agency_id").eq("id", providerId).maybeSingle();
  if (!p?.agency_id) return defaultPct;
  const { data: a } = await admin.from("agencies").select("fee_pct").eq("id", p.agency_id).maybeSingle();
  return a?.fee_pct == null ? defaultPct : Number(a.fee_pct);
}

export async function settings() {
  const { data } = await admin.from("app_settings").select("key, value");
  const m: Record<string, number> = {};
  (data ?? []).forEach((r) => (m[r.key] = Number(r.value)));
  return {
    feePct: m.platform_fee_pct ?? 20,
    taxPct: m.tax_rate_pct ?? 0,
    holdHours: m.new_seeker_hold_hours ?? 24,
    autoReleaseHours: m.auto_release_hours ?? 36,
  };
}

export function money(hourlyRate: number, hours: number, feePct: number, taxPct: number) {
  const amount = Math.round(hourlyRate * hours * 100);
  return {
    amount,
    fee: Math.round((amount * feePct) / 100),
    tax: Math.round((amount * taxPct) / 100),
  };
}

export type BookingRow = {
  id: string;
  customer_id: string;
  provider_id: string;
  starts_at: string;
  hours: number;
  status: string;
  payment_status: string;
  payment_intent_id: string | null;
  transfer_id: string | null;
  amount_cents: number | null;
  fee_cents: number | null;
  release_after: string | null;
  cancel_hours: number | null;
  payout_hold?: boolean;
  payment_method_id?: string | null;
  one_time_card?: boolean;
};

export async function getBooking(id: string) {
  const { data } = await admin.from("bookings").select("*").eq("id", id).maybeSingle();
  return data as BookingRow | null;
}

// Pay the caregiver (amount minus our fee) once the release time has passed.
export async function releaseBooking(b: BookingRow): Promise<"released" | "waiting" | "skipped"> {
  if (b.status !== "completed" || b.payment_status !== "paid" || !b.payment_intent_id) return "skipped";
  if (b.payout_hold) return "waiting"; // a problem was reported: an admin decides first
  if (!b.release_after || new Date(b.release_after).getTime() > Date.now()) return "waiting";
  const { data: acct } = await admin
    .from("stripe_accounts")
    .select("connect_account_id, payouts_enabled")
    .eq("user_id", await payoutOwner(b.provider_id))
    .maybeSingle();
  if (!acct?.connect_account_id || !acct.payouts_enabled) return "waiting";
  const pi = await stripe.paymentIntents.retrieve(b.payment_intent_id);
  const charge = typeof pi.latest_charge === "string" ? pi.latest_charge : pi.latest_charge?.id;
  const payout = (b.amount_cents ?? 0) - (b.fee_cents ?? 0);
  if (payout <= 0 || !charge) return "skipped";
  const t = await stripe.transfers.create(
    {
      amount: payout,
      currency: "usd",
      destination: acct.connect_account_id,
      source_transaction: charge,
      transfer_group: b.id,
      metadata: { booking_id: b.id },
    },
    { idempotencyKey: `transfer-${b.id}-${acct.connect_account_id}` },
  );
  // Remember which bank the money goes to, so the "You have been paid" message can name it.
  try {
    const ext = await stripe.accounts.listExternalAccounts(acct.connect_account_id, { object: "bank_account", limit: 1 });
    const bank = ext.data[0] as { bank_name?: string | null; last4?: string } | undefined;
    if (bank?.last4) await admin.from("stripe_accounts").update({ bank_last4: bank.last4, bank_name: bank.bank_name ?? null }).eq("connect_account_id", acct.connect_account_id);
  } catch {}
  await admin.from("bookings").update({ payment_status: "released", transfer_id: t.id }).eq("id", b.id);
  return "released";
}

// A customer with no completed bookings yet gets the extra hold before the caregiver is paid.
export async function releaseTimeFor(customerId: string, holdHours: number) {
  const { count } = await admin
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", customerId)
    .eq("status", "completed");
  const isNew = (count ?? 0) === 0;
  return new Date(Date.now() + (isNew ? holdHours : 0) * 3600_000).toISOString();
}

// For debugging only: says what kind of Supabase key is configured, never the key itself.
export function keyKind() {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (k.startsWith("sb_secret_")) return "secret";
  if (k.startsWith("sb_publishable_")) return "publishable";
  try {
    const role = JSON.parse(Buffer.from(k.split(".")[1], "base64url").toString()).role;
    return `jwt:${role}`;
  } catch {
    return k ? "unknown" : "missing";
  }
}

// A card entered "without saving" is attached to the customer in Stripe only so the caregiver's accept can charge it.
// Once every booking that uses it is finished, remove it. Also removes abandoned one-time cards.
export async function dropOneTimeCards(customerId?: string) {
  try {
    let q = admin.from("bookings").select("customer_id, payment_method_id, status").eq("one_time_card", true).is("pm_dropped_at", null).not("payment_method_id", "is", null);
    if (customerId) q = q.eq("customer_id", customerId);
    const { data } = await q;
    const rows = (data ?? []) as { customer_id: string; payment_method_id: string; status: string }[];
    const seen = new Set<string>();
    for (const r of rows) {
      const key = `${r.customer_id}:${r.payment_method_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const group = rows.filter((x) => x.customer_id === r.customer_id && x.payment_method_id === r.payment_method_id);
      if (group.some((x) => x.status === "requested" || x.status === "confirmed")) continue;
      try {
        const pm = await stripe.paymentMethods.retrieve(r.payment_method_id);
        const owner = typeof pm.customer === "string" ? pm.customer : pm.customer?.id;
        const { data: acc } = await admin.from("stripe_accounts").select("stripe_customer_id").eq("user_id", r.customer_id).maybeSingle();
        if (owner && owner === acc?.stripe_customer_id) await stripe.paymentMethods.detach(r.payment_method_id);
      } catch {}
      await admin.from("bookings").update({ pm_dropped_at: new Date().toISOString() }).eq("one_time_card", true).eq("payment_method_id", r.payment_method_id).eq("customer_id", r.customer_id);
    }
  } catch (e) {
    console.error("dropOneTimeCards failed:", e instanceof Error ? e.message : e);
  }
}
