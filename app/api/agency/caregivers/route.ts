import { admin, getUser } from "@/lib/server";

// The agency's private roster of the people it sends. Families never see these names before a booking is confirmed.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { data: agency } = await admin.from("agencies").select("id").eq("id", user.id).maybeSingle();
  if (!agency) return Response.json({ error: "Only agencies can do this." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { action?: string; id?: string; name?: string; phone?: string };
  if (b.action === "add") {
    const name = String(b.name ?? "").trim();
    if (name.length < 2) return Response.json({ error: "Please enter the caregiver's name." }, { status: 400 });
    const { error } = await admin.from("agency_caregivers").insert({ agency_id: user.id, name, phone: String(b.phone ?? "").trim() || null });
    return error ? Response.json({ error: "Could not add the caregiver." }, { status: 500 }) : Response.json({ ok: true });
  }
  if (b.action === "remove") {
    await admin.from("agency_caregivers").update({ active: false }).eq("id", String(b.id ?? "")).eq("agency_id", user.id);
    return Response.json({ ok: true });
  }
  return Response.json({ error: "Unknown action." }, { status: 400 });
}
