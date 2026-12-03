import zipcodes from "zipcodes";
import { admin, getUser } from "@/lib/server";

// Caregiver saves their ZIP. With no ZIP in the body, we use the ZIP from sign-up.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { zip?: string };
  let zip = (body.zip ?? "").trim();
  if (!zip) {
    const { data } = await admin.from("user_private").select("zip").eq("id", user.id).maybeSingle();
    zip = String(data?.zip ?? "").trim().slice(0, 5);
  }
  const z = /^\d{5}$/.test(zip) ? zipcodes.lookup(zip) : null;
  if (!z) return Response.json({ error: "Enter a valid 5-digit ZIP code." }, { status: 400 });
  const { error } = await admin.from("provider_profiles").update({ zip, lat: z.latitude, lng: z.longitude }).eq("id", user.id);
  if (error) return Response.json({ error: "Could not save your ZIP code." }, { status: 500 });
  return Response.json({ zip, city: z.city });
}
