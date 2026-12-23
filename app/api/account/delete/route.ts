import { admin, getUser, stripe } from "@/lib/server";

// Deletes the signed-in person's account (required by the App Store and Google Play).
// Booking and payment records must be kept for the money trail, so when a person has any, we
// erase everything personal and lock the login instead of removing the rows.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const id = user.id;

  const { data: admins } = await admin.from("admins").select("user_id").eq("user_id", id).limit(1);
  if (admins?.length) return Response.json({ error: "Admin accounts can't be deleted here." }, { status: 403 });

  // Don't delete in the middle of a job or while money is still moving.
  const { data: open } = await admin.from("bookings").select("id, status, transfer_id, amount_cents, payment_status")
    .or(`customer_id.eq.${id},provider_id.eq.${id}`);
  const busy = (open ?? []).some((b) =>
    b.status === "requested" || b.status === "confirmed" ||
    (b.status === "completed" && !b.transfer_id && (b.amount_cents ?? 0) > 0 && !["none", "refunded", "released"].includes(b.payment_status ?? "none")));
  if (busy) return Response.json({ error: "You have a booking that isn't finished yet. Please cancel or complete it first, or email hello@nurtche.com." }, { status: 409 });

  // Stripe: remove saved cards by deleting the customer. The caregiver payout account is left to Stripe.
  const { data: sa } = await admin.from("stripe_accounts").select("stripe_customer_id").eq("user_id", id).maybeSingle();
  if (sa?.stripe_customer_id) await stripe.customers.del(sa.stripe_customer_id).catch(() => {});

  // Personal data goes either way.
  await Promise.all([
    admin.from("push_tokens").delete().eq("user_id", id),
    admin.from("notifications").delete().eq("user_id", id),
    admin.from("seeker_addresses").delete().eq("user_id", id),
    admin.from("user_private").delete().eq("id", id),
    admin.from("provider_listings").delete().eq("provider_id", id),
    admin.from("provider_media").delete().eq("provider_id", id),
    admin.from("provider_availability").delete().eq("provider_id", id),
    admin.from("provider_time_off").delete().eq("provider_id", id),
    admin.from("private_offers").delete().or(`customer_id.eq.${id},provider_id.eq.${id}`),
    admin.from("messages").delete().eq("sender_id", id),
    admin.from("conversations").delete().or(`customer_id.eq.${id},provider_id.eq.${id}`),
  ]);

  const { count } = await admin.from("bookings").select("id", { count: "exact", head: true }).or(`customer_id.eq.${id},provider_id.eq.${id}`);
  const { count: rv } = await admin.from("reviews").select("id", { count: "exact", head: true }).or(`customer_id.eq.${id},provider_id.eq.${id}`);

  if (!count && !rv) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) return Response.json({ error: "Could not delete your account. Please email hello@nurtche.com." }, { status: 500 });
    return Response.json({ ok: true });
  }

  // Keep the records, erase the person.
  await admin.from("profiles").update({ full_name: "Deleted user", phone: null, city: null }).eq("id", id);
  await admin.from("provider_profiles").update({ display_name: "Deleted user", bio: null, photo_url: null, zip: null, lat: null, lng: null, city: null, status: "suspended" }).eq("id", id);
  const { error } = await admin.auth.admin.updateUserById(id, {
    email: `deleted-${id}@deleted.nurtche.invalid`,
    password: crypto.randomUUID() + crypto.randomUUID(),
    user_metadata: {},
    ban_duration: "876000h",
  });
  if (error) return Response.json({ error: "Could not delete your account. Please email hello@nurtche.com." }, { status: 500 });
  return Response.json({ ok: true });
}
