import { admin, stripe } from "@/lib/server";

export type BgBlock = { code: "bg_required" | "bg_pending" | "bg_failed" | "bg_lapsed"; error: string };

// A caregiver may list freely, but accepting a booking needs a cleared check and a paid-up monthly.
// Agencies vouch for their own caregivers, and the built-in demo profiles are exempt.
export async function bgBlock(providerId: string): Promise<BgBlock | null> {
  if (providerId.startsWith("00000000-0000-4000-8000-")) return null;
  const { data: p } = await admin.from("provider_profiles").select("agency_id, background_status, bg_paid_at, bg_sub_id").eq("id", providerId).maybeSingle();
  if (!p || p.agency_id) return null;
  if (p.background_status !== "clear") {
    if (!p.bg_paid_at && (!p.background_status || p.background_status === "not_started")) return { code: "bg_required", error: "A background check is required before you can accept bookings." };
    if (p.background_status === "not_eligible") return { code: "bg_failed", error: "Your background check could not be approved, so you can't accept bookings." };
    return { code: "bg_pending", error: "Your background check is still in progress. You can accept bookings once it clears." };
  }
  if (p.bg_sub_id) {
    try {
      const sub = await stripe.subscriptions.retrieve(p.bg_sub_id);
      if (!["active", "trialing"].includes(sub.status)) return { code: "bg_lapsed", error: "Your $3.99 monthly payment needs attention before you can accept bookings." };
    } catch { /* if Stripe can't be reached, don't block a cleared caregiver */ }
  }
  return null;
}
