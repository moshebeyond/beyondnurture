import { admin, getUser } from "@/lib/server";

// The agency owner's dashboard data: team, pending invites and earnings.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { data: agency } = await admin.from("agencies").select("id, name, fee_pct, attested_at, status").eq("id", user.id).maybeSingle();
  if (!agency) return Response.json({ agency: null });
  const [{ data: agents }, { data: invites }, { data: stripeRow }] = await Promise.all([
    admin.from("provider_profiles").select("id, display_name, service, status, city, created_at").eq("agency_id", user.id),
    admin.from("agency_invites").select("token, email, expires_at, used_at").eq("agency_id", user.id).eq("kind", "agent").is("used_at", null).gt("expires_at", new Date().toISOString()),
    admin.from("stripe_accounts").select("payouts_enabled").eq("user_id", user.id).maybeSingle(),
  ]);
  const ids = (agents ?? []).map((a) => a.id);
  let jobs = 0, gross = 0, fees = 0;
  if (ids.length) {
    const { data: bs } = await admin.from("bookings").select("amount_cents, fee_cents, status, payment_status").in("provider_id", ids);
    (bs ?? []).filter((b) => ["released", "paid"].includes(b.payment_status ?? "") && b.status === "completed").forEach((b) => { jobs++; gross += b.amount_cents ?? 0; fees += b.fee_cents ?? 0; });
  }
  return Response.json({ agency: { ...agency, payoutsEnabled: !!stripeRow?.payouts_enabled }, agents: agents ?? [], invites: invites ?? [], stats: { jobs, gross, fees, net: gross - fees } });
}
