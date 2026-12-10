import { admin, getUser } from "@/lib/server";

// Caregiver: the seeker's address and phone for ONE booking, only while the job is confirmed and paid.
// Hidden again as soon as the job is completed, cancelled or refunded.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { booking_id } = (await req.json().catch(() => ({}))) as { booking_id?: string };
  if (!booking_id) return Response.json({ error: "Missing booking." }, { status: 400 });
  const { data: b } = await admin
    .from("bookings")
    .select("customer_id, provider_id, status, payment_status, address_id")
    .eq("id", booking_id)
    .maybeSingle();
  if (!b || b.provider_id !== user.id) return Response.json({ address: null });
  if (b.status !== "confirmed" || b.payment_status !== "paid") return Response.json({ address: null });
  const [{ data: a }, { data: p }] = await Promise.all([
    b.address_id ? admin.from("seeker_addresses").select("label, street, city, state, zip").eq("id", b.address_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("user_private").select("phone, street, city, state, zip").eq("id", b.customer_id).maybeSingle(),
  ]);
  const addr = a ?? (p?.street ? { label: "Home", street: p.street, city: p.city, state: p.state, zip: p.zip } : null);
  return Response.json({ address: addr, phone: p?.phone ?? null });
}
