import { admin, getUser, siteOrigin, stripe } from "@/lib/server";

// Caregiver: start (or restart) Stripe Identity. Returns the secure page where they scan an ID and take a selfie.
export async function POST(req: Request) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
    const { data: pp } = await admin.from("provider_profiles").select("id, id_verified").eq("id", user.id).maybeSingle();
    if (!pp) return Response.json({ error: "Only caregivers can verify an ID." }, { status: 403 });
    if (pp.id_verified) return Response.json({ verified: true });

    const origin = siteOrigin(req);
    const s = await stripe.identity.verificationSessions.create({
      type: "document",
      options: { document: { require_matching_selfie: true, require_live_capture: true } },
      metadata: { user_id: user.id },
      return_url: `${origin}/dashboard?view=caregiver&idv=1`,
    });
    const up = await admin.from("provider_profiles").update({ id_verification_session: s.id }).eq("id", user.id);
    if (up.error) throw new Error("could not save verification session: " + up.error.message);
    return Response.json({ url: s.url });
  } catch (e) {
    console.error("identity start failed", e);
    return Response.json({ error: "ID verification is not available right now. Please try again later." }, { status: 500 });
  }
}
