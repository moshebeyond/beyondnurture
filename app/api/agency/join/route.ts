import { admin, getUser } from "@/lib/server";

const SERVICES = ["pet", "house", "child", "senior"];

// An agent joins an agency from its one-time link. The agency vouches for them, so they are approved without a Checkr check.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { token?: string; service?: string; rate?: number; bio?: string };
  const { data: inv } = await admin.from("agency_invites").select("*").eq("token", String(b.token ?? "")).eq("kind", "agent").maybeSingle();
  if (!inv || inv.used_at || new Date(inv.expires_at) < new Date()) return Response.json({ error: "This invite link is invalid or has expired. Please ask your agency for a new one." }, { status: 410 });
  const service = String(b.service ?? "");
  const rate = Number(b.rate);
  if (!SERVICES.includes(service)) return Response.json({ error: "Please choose a service." }, { status: 400 });
  if (!(rate >= 5)) return Response.json({ error: "Hourly rate must be at least $5." }, { status: 400 });
  const bio = String(b.bio ?? "").trim() || null;
  if (bio && /(https?:\/\/|www\.)/i.test(bio)) return Response.json({ error: "Links aren't allowed in descriptions." }, { status: 400 });
  const { data: isAgency } = await admin.from("agencies").select("id").eq("id", user.id).maybeSingle();
  if (isAgency) return Response.json({ error: "This account is an agency. Please use a different email as an agent." }, { status: 409 });
  const { data: prov } = await admin.from("provider_profiles").select("id, agency_id").eq("id", user.id).maybeSingle();
  if (prov) return Response.json({ error: "This account is already a caregiver." }, { status: 409 });
  const { data: prof } = await admin.from("profiles").select("full_name, city").eq("id", user.id).maybeSingle();
  const { error } = await admin.from("provider_profiles").insert({ id: user.id, display_name: prof?.full_name || "Caregiver", city: prof?.city ?? null, service, hourly_rate: rate, bio, agency_id: inv.agency_id, status: "approved", background_status: "not_started" });
  if (error) return Response.json({ error: "We couldn't create your profile. Please try again." }, { status: 500 });
  await admin.from("provider_listings").insert({ provider_id: user.id, service, hourly_rate: rate, bio });
  await admin.from("affiliates").upsert({ provider_id: user.id, code: (await admin.rpc("new_affiliate_code")).data }, { onConflict: "provider_id", ignoreDuplicates: true });
  await admin.from("agency_invites").update({ used_at: new Date().toISOString(), used_by: user.id }).eq("token", inv.token);
  return Response.json({ ok: true });
}
