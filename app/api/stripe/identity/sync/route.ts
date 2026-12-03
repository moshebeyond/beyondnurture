import { admin, getUser, stripe } from "@/lib/server";

// Ask Stripe how this caregiver's ID check went; mark them verified only if Stripe says so.
export async function POST(req: Request) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
    const { data: pp } = await admin
      .from("provider_profiles")
      .select("id_verified, id_verification_session")
      .eq("id", user.id)
      .maybeSingle();
    if (!pp) return Response.json({ status: "none" });
    if (pp.id_verified) return Response.json({ status: "verified" });
    if (!pp.id_verification_session) return Response.json({ status: "not_started" });

    const s = await stripe.identity.verificationSessions.retrieve(pp.id_verification_session);
    if (s.metadata?.user_id !== user.id) return Response.json({ status: "not_started" });
    if (s.status === "verified") {
      const up = await admin.from("provider_profiles").update({ id_verified: true, id_verified_at: new Date().toISOString() }).eq("id", user.id);
      if (up.error) throw new Error("could not save verified status: " + up.error.message);
      return Response.json({ status: "verified" });
    }
    // processing = Stripe is still checking; requires_input = not finished or failed; canceled = start over
    return Response.json({ status: s.status === "canceled" ? "not_started" : s.status });
  } catch (e) {
    console.error("identity sync failed", e);
    return Response.json({ status: "error" });
  }
}
