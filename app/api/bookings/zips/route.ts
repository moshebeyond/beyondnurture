import { admin, getUser } from "@/lib/server";

// A caregiver sees the job-site ZIP code on a request (never the street) so they can judge the distance before accepting.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { ids?: string[] };
  const ids = (b.ids ?? []).filter((x) => typeof x === "string").slice(0, 200);
  if (!ids.length) return Response.json({ zips: {} });
  const { data: bs } = await admin.from("bookings").select("id, address_id").in("id", ids).eq("provider_id", user.id).not("address_id", "is", null);
  const addrIds = [...new Set((bs ?? []).map((x) => x.address_id as string))];
  if (!addrIds.length) return Response.json({ zips: {} });
  const { data: addrs } = await admin.from("seeker_addresses").select("id, zip").in("id", addrIds);
  const zipBy = new Map((addrs ?? []).map((a) => [a.id, a.zip as string | null]));
  const zips: Record<string, string> = {};
  (bs ?? []).forEach((x) => { const z = zipBy.get(x.address_id as string); if (z) zips[x.id] = z; });
  return Response.json({ zips });
}
