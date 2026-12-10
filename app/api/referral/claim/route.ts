import { admin, getUser } from "@/lib/server";

// After a Google/Apple sign-up, credit the caregiver whose link brought this person.
// Only counts for brand-new accounts (created in the last 15 minutes) and never for yourself.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { code } = (await req.json().catch(() => ({}))) as { code?: string };
  const c = String(code ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12).toUpperCase();
  if (!c) return Response.json({ ok: true });
  if (Date.now() - new Date(user.created_at).getTime() > 15 * 60 * 1000) return Response.json({ ok: true });
  const { data: aff } = await admin.from("affiliates").select("provider_id").eq("code", c).maybeSingle();
  if (!aff || aff.provider_id === user.id) return Response.json({ ok: true });
  await admin.from("referrals").upsert({ referrer_id: aff.provider_id, referred_id: user.id }, { onConflict: "referred_id", ignoreDuplicates: true });
  return Response.json({ ok: true });
}
