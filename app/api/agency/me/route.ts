import { admin, getUser } from "@/lib/server";

// The agency owner's dashboard data: caregiver roster and earnings.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { data: agency } = await admin.from("agencies").select("id, name, fee_pct, attested_at, status").eq("id", user.id).maybeSingle();
  if (!agency) return Response.json({ agency: null });
  const [{ data: caregivers }, { data: stripeRow }, { data: bs }, { data: lst }] = await Promise.all([
    admin.from("agency_caregivers").select("id, name, phone, active, created_at, photo_url, bio, languages").eq("agency_id", user.id).order("created_at"),
    admin.from("stripe_accounts").select("payouts_enabled").eq("user_id", user.id).maybeSingle(),
    admin.from("bookings").select("amount_cents, fee_cents, status, payment_status").eq("provider_id", user.id),
    admin.from("provider_listings").select("id, caregiver_id, service, hourly_rate").eq("provider_id", user.id).not("caregiver_id", "is", null),
  ]);
  let jobs = 0, gross = 0, fees = 0;
  (bs ?? []).filter((b) => ["released", "paid"].includes(b.payment_status ?? "") && b.status === "completed").forEach((b) => { jobs++; gross += b.amount_cents ?? 0; fees += b.fee_cents ?? 0; });
  return Response.json({ agencyId: user.id, agency: { ...agency, payoutsEnabled: !!stripeRow?.payouts_enabled }, caregivers: caregivers ?? [], listings: lst ?? [], stats: { jobs, gross, fees, net: gross - fees } });
}
