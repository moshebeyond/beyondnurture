import { randomBytes } from "crypto";
import { admin, getUser, siteOrigin } from "@/lib/server";

// The agency owner invites one agent. The link works once and lasts 14 days.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { data: agency } = await admin.from("agencies").select("id, name, status").eq("id", user.id).maybeSingle();
  if (!agency || agency.status !== "active") return Response.json({ error: "Not allowed." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { email?: string };
  const token = randomBytes(24).toString("base64url");
  await admin.from("agency_invites").insert({ token, kind: "agent", agency_id: agency.id, agency_name: agency.name, email: String(b.email ?? "").trim() || null, expires_at: new Date(Date.now() + 14 * 864e5).toISOString(), created_by: user.id });
  return Response.json({ ok: true, link: `${siteOrigin(req)}/agent-join?token=${token}` });
}
