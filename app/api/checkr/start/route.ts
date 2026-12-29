import { admin, getUser } from "@/lib/server";
import { beginCheck } from "@/lib/checkrStart";

const STATES = /^[A-Z]{2}$/;

// Re-sends the Checkr invitation if the first attempt after payment failed. A caregiver must have paid first.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { state?: string };
  const { data: p } = await admin.from("provider_profiles").select("bg_paid_at, bg_state").eq("id", user.id).maybeSingle();
  if (!p?.bg_paid_at) return Response.json({ error: "Please pay for your background check first.", code: "bg_required" }, { status: 402 });
  const state = String(body.state ?? p.bg_state ?? "").toUpperCase();
  if (!STATES.test(state)) return Response.json({ error: "Please choose your state." }, { status: 400 });
  const r = await beginCheck(user.id, user.email!, state);
  return r.ok ? Response.json({ ok: true }) : Response.json({ error: r.error }, { status: r.status });
}
