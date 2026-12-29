import { flushNotificationEmails } from "@/lib/notify";
import { admin, payoutOwner, dropOneTimeCards, stripe, releaseBooking, releaseTimeFor, settings, type BookingRow } from "@/lib/server";

// Safe to call any time: it only does what the rules already say is due.
// 1) Jobs finished 36+ hours ago that the customer never marked complete are completed automatically.
// 2) Completed jobs whose release time has passed are paid out to the caregiver.
export async function GET() {
  await admin.rpc("expire_stale_requests");
  const st = await settings();
  const { data: open } = await admin.from("bookings").select("*").eq("status", "confirmed").eq("payment_status", "paid");
  let auto = 0;
  for (const b of (open ?? []) as BookingRow[]) {
    const end = new Date(b.starts_at).getTime() + Number(b.hours) * 3600_000;
    if (Date.now() > end + st.autoReleaseHours * 3600_000) {
      const release_after = await releaseTimeFor(b.customer_id, st.holdHours);
      await admin.from("bookings").update({ status: "completed", release_after }).eq("id", b.id).eq("status", "confirmed");
      auto++;
      await admin.rpc("notify_user", { p_user: b.customer_id, p_kind: "job_complete", p_title: "Your job is complete: please rate it", p_body: "Your booking has finished. Please rate your caregiver and leave a review.", p_link: "/settings/bookings", p_email: true });
      await admin.rpc("notify_user", { p_user: b.provider_id, p_kind: "job_complete", p_title: "Job complete: how was it?", p_body: "Your job is complete. Please leave the customer a review.", p_link: "/dashboard?view=caregiver&tab=requests", p_email: true });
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
        const { data: a } = await admin.from("stripe_accounts").select("connect_account_id").eq("user_id", await payoutOwner(b.provider_id)).maybeSingle();
        const acc = await stripe.accounts.retrieve(a?.connect_account_id as string);
        const bal = await stripe.balance.retrieve();
        const ac = acc as unknown as Record<string, unknown>;
        console.error("diag connected:", JSON.stringify({ caps: ac.capabilities, country: ac.country, type: ac.type, tos: ac.tos_acceptance, controller: ac.controller }));
        console.error("diag balance:", JSON.stringify({ available: bal.available, pending: bal.pending }));
      } catch (e2) {
        console.error("diag failed:", e2 instanceof Error ? e2.message : e2);
      }
    }
  }
  await dropOneTimeCards();
  await flushNotificationEmails();
  return Response.json({ autoCompleted: auto, released });
}
