import { admin, getUser } from "@/lib/server";

const ATTEST = "I confirm that every caregiver my agency sends to a family has passed a background check done by my agency, and that my agency takes full responsibility for them and for the care they provide. If my agency provides hands-on personal care or home health aide services, it holds a current New York State Department of Health home care license (LHCSA or CHHA), and I will send a copy on request.";

// An invited agency creates its account from a one-time invite link. The owner must confirm the background-check responsibility statement.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { token?: string; signer?: string; attested?: boolean; name?: string };
  if (!b.attested) return Response.json({ error: "Please confirm the statement to continue." }, { status: 400 });
  const signer = String(b.signer ?? "").trim();
  if (signer.length < 3) return Response.json({ error: "Please type your full name to sign." }, { status: 400 });
  const { data: inv } = await admin.from("agency_invites").select("*").eq("token", String(b.token ?? "")).eq("kind", "agency").maybeSingle();
  if (!inv || inv.used_at || new Date(inv.expires_at) < new Date()) return Response.json({ error: "This invite link is invalid or has expired. Please ask Nurtche for a new one." }, { status: 410 });
  const { data: existing } = await admin.from("agencies").select("id").eq("id", user.id).maybeSingle();
  if (existing) return Response.json({ error: "This account is already an agency." }, { status: 409 });
  const { data: prov } = await admin.from("provider_profiles").select("id").eq("id", user.id).maybeSingle();
  if (prov) return Response.json({ error: "This account is already a caregiver. Please use a different email for the agency." }, { status: 409 });
  const name = String(b.name ?? inv.agency_name ?? "").trim() || "Agency";
  const { error } = await admin.from("agencies").insert({ id: user.id, name, fee_pct: inv.fee_pct, attested_at: new Date().toISOString(), attested_by: `${signer} (${user.email}) - ${ATTEST}` });
  if (error) return Response.json({ error: "We couldn't create the agency. Please try again." }, { status: 500 });
  // The agency itself is the one listing families see: its listings, requests and messages run through this profile.
  const { data: prof } = await admin.from("profiles").select("city").eq("id", user.id).maybeSingle();
  const { error: pe } = await admin.from("provider_profiles").insert({ id: user.id, display_name: "Care team", city: prof?.city ?? null, service: "senior", hourly_rate: 30, agency_id: user.id, status: "approved", background_status: "not_started" });
  if (pe) { await admin.from("agencies").delete().eq("id", user.id); return Response.json({ error: "We couldn't create the agency. Please try again." }, { status: 500 }); }
  await admin.from("affiliates").upsert({ provider_id: user.id, code: (await admin.rpc("new_affiliate_code")).data }, { onConflict: "provider_id", ignoreDuplicates: true });
  await admin.from("agency_invites").update({ used_at: new Date().toISOString(), used_by: user.id }).eq("token", inv.token);
  return Response.json({ ok: true });
}
