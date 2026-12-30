import { admin, getUser } from "@/lib/server";
import { LANGUAGES } from "@/lib/languages";

const SERVICES = ["pet", "house", "child", "senior"];

// The agency's caregivers. Each has a public profile (name, photo, about, languages, services and rates) that families can search and book.
// Messages, requests, payouts and support all go to the agency.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { data: agency } = await admin.from("agencies").select("id").eq("id", user.id).maybeSingle();
  if (!agency) return Response.json({ error: "Only agencies can do this." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as {
    action?: string; id?: string; name?: string; phone?: string; bio?: string; languages?: string[]; photo_url?: string | null;
    service?: string; rate?: number; listing_id?: string;
  };
  const own = async (id: string) => {
    const { data } = await admin.from("agency_caregivers").select("id").eq("id", id).eq("agency_id", user.id).maybeSingle();
    return !!data;
  };
  if (b.action === "add") {
    const name = String(b.name ?? "").trim();
    if (name.length < 2) return Response.json({ error: "Please enter the caregiver's name." }, { status: 400 });
    const { data, error } = await admin.from("agency_caregivers").insert({ agency_id: user.id, name, phone: String(b.phone ?? "").trim() || null }).select("id").single();
    return error ? Response.json({ error: "Could not add the caregiver." }, { status: 500 }) : Response.json({ ok: true, id: data.id });
  }
  if (b.action === "update") {
    const id = String(b.id ?? "");
    if (!(await own(id))) return Response.json({ error: "Caregiver not found." }, { status: 404 });
    const patch: Record<string, unknown> = {};
    if (b.name !== undefined) {
      const n = String(b.name).trim();
      if (n.length < 2) return Response.json({ error: "Please enter the caregiver's name." }, { status: 400 });
      patch.name = n;
    }
    if (b.phone !== undefined) patch.phone = String(b.phone).trim() || null;
    if (b.bio !== undefined) patch.bio = String(b.bio).trim().slice(0, 1500) || null;
    if (b.languages !== undefined) patch.languages = (b.languages ?? []).filter((l) => (LANGUAGES as readonly string[]).includes(l));
    if (b.photo_url !== undefined) {
      if (b.photo_url && !String(b.photo_url).includes(`/avatars/${user.id}/`)) return Response.json({ error: "Invalid photo." }, { status: 400 });
      patch.photo_url = b.photo_url || null;
    }
    const { error } = await admin.from("agency_caregivers").update(patch).eq("id", id);
    return error ? Response.json({ error: "Could not save." }, { status: 500 }) : Response.json({ ok: true });
  }
  if (b.action === "remove") {
    const id = String(b.id ?? "");
    await admin.from("agency_caregivers").update({ active: false }).eq("id", id).eq("agency_id", user.id);
    await admin.from("provider_listings").delete().eq("caregiver_id", id).eq("provider_id", user.id);
    return Response.json({ ok: true });
  }
  if (b.action === "set_service") {
    const id = String(b.id ?? "");
    if (!(await own(id))) return Response.json({ error: "Caregiver not found." }, { status: 404 });
    if (!SERVICES.includes(String(b.service))) return Response.json({ error: "Please choose a service." }, { status: 400 });
    const rate = Number(b.rate);
    if (!(rate >= 5)) return Response.json({ error: "Hourly rate must be at least $5." }, { status: 400 });
    const { data: ex } = await admin.from("provider_listings").select("id").eq("provider_id", user.id).eq("caregiver_id", id).eq("service", b.service!).maybeSingle();
    if (ex) {
      const { error } = await admin.from("provider_listings").update({ hourly_rate: rate }).eq("id", ex.id);
      return error ? Response.json({ error: "Could not save." }, { status: 500 }) : Response.json({ ok: true });
    }
    const { error } = await admin.from("provider_listings").insert({ provider_id: user.id, caregiver_id: id, service: b.service, hourly_rate: rate });
    return error ? Response.json({ error: error.message.includes("senior_license") ? "Senior care needs your agency's NY license on file." : "Could not save." }, { status: 500 }) : Response.json({ ok: true });
  }
  if (b.action === "remove_service") {
    await admin.from("provider_listings").delete().eq("id", String(b.listing_id ?? "")).eq("provider_id", user.id).not("caregiver_id", "is", null);
    return Response.json({ ok: true });
  }
  return Response.json({ error: "Unknown action." }, { status: 400 });
}
