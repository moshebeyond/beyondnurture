import { admin, stripe, releaseBooking, releaseTimeFor, settings, type BookingRow } from "@/lib/server";

// Safe to call any time: it only does what the rules already say is due.
// 1) Jobs finished 36+ hours ago that the customer never marked complete are completed automatically.
// 2) Completed jobs whose release time has passed are paid out to the caregiver.
export async function GET() {
  const st = await settings();
  const { data: open } = await admin.from("bookings").select("*").eq("status", "confirmed").eq("payment_status", "paid");
  let auto = 0;
  for (const b of (open ?? []) as BookingRow[]) {
    const end = new Date(b.starts_at).getTime() + Number(b.hours) * 3600_000;
    if (Date.now() > end + st.autoReleaseHours * 3600_000) {
      const release_after = await releaseTimeFor(b.customer_id, st.holdHours);
      await admin.from("bookings").update({ status: "completed", release_after }).eq("id", b.id).eq("status", "confirmed");
      auto++;
    }
  }
  const { data: due } = await admin.from("bookings").select("*").eq("status", "completed").eq("payment_status", "paid");
  let released = 0;
  for (const b of (due ?? []) as BookingRow[]) {
    try {
      const r = await releaseBooking(b);
      if (r === "released") released++;
      else console.error("release not done:", b.id, r);
    } catch (e) {
      console.error("release failed:", b.id, e instanceof Error ? e.message : e);
      try {
        const { data: a } = await admin.from("stripe_accounts").select("connect_account_id").eq("user_id", b.provider_id).maybeSingle();
        const acc = await stripe.accounts.retrieve(a?.connect_account_id as string);
        const me = await stripe.accounts.retrieve();
        console.error("diag connected:", JSON.stringify({ caps: acc.capabilities, country: acc.country, type: acc.type, tos: acc.tos_acceptance, controller: acc.controller, req: acc.requirements?.disabled_reason }));
        console.error("diag platform:", JSON.stringify({ id: me.id, country: me.country, caps: me.capabilities, charges: me.charges_enabled, req: me.requirements?.disabled_reason }));
      } catch (e2) {
        console.error("diag failed:", e2 instanceof Error ? e2.message : e2);
      }
    }
  }
  return Response.json({ autoCompleted: auto, released });
}
