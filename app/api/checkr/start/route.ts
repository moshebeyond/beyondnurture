import { admin, getUser } from "@/lib/server";
import { checkrConfigured, defaultPackage, startCheck } from "@/lib/checkr";

const STATES = /^[A-Z]{2}$/;

// A caregiver starts their own background check. Checkr then emails them a private link to enter their details.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  if (!checkrConfigured()) return Response.json({ error: "Background checks are not turned on yet." }, { status: 503 });
  const body = (await req.json().catch(() => ({}))) as { state?: string; consent?: boolean };
  if (!body.consent) return Response.json({ error: "Please confirm that you agree." }, { status: 400 });
  const state = String(body.state ?? "").toUpperCase();
  if (!STATES.test(state)) return Response.json({ error: "Please choose your state." }, { status: 400 });

  const { data: p } = await admin.from("provider_profiles").select("display_name, city, background_status").eq("id", user.id).maybeSingle();
  if (!p) return Response.json({ error: "Caregiver profile not found." }, { status: 404 });
  if (p.background_status === "clear") return Response.json({ error: "Your background check is already clear." }, { status: 409 });
  if (p.background_status === "invitation_sent" || p.background_status === "pending") return Response.json({ error: "Your background check is already in progress." }, { status: 409 });

  const { data: prof } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const full = (prof?.full_name || p.display_name || "").trim();
  const [first, ...rest] = full.split(/\s+/);
  const last = rest.join(" ");
  if (!first || !last) return Response.json({ error: "Please add your first and last name in Profile first." }, { status: 400 });

  const pkgSlug = await defaultPackage();
  if (!pkgSlug) return Response.json({ error: "Background checks are not set up yet." }, { status: 503 });
  const r = await startCheck({ custom_id: user.id, first_name: first, last_name: last, email: user.email!, package: pkgSlug, state, city: p.city ?? undefined });
  if (!r.ok) { console.error("checkr start failed:", r.error); return Response.json({ error: "We couldn't start your check. Please try again later." }, { status: 502 }); }
  await admin.from("background_checks").insert({ provider_id: user.id, candidate_id: r.candidate_id, invitation_id: r.invitation_id, invitation_url: r.invitation_url, package: pkgSlug, work_state: state, work_city: p.city, status: "invitation_sent", started_by: user.id });
  await admin.from("provider_profiles").update({ background_status: "invitation_sent", background_cleared: false }).eq("id", user.id);
  return Response.json({ ok: true });
}
