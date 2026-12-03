import zipcodes from "zipcodes";

// Public: turn a 5-digit ZIP into approximate coordinates (used by Find care).
export async function GET(req: Request) {
  const zip = new URL(req.url).searchParams.get("zip") ?? "";
  const z = /^\d{5}$/.test(zip) ? zipcodes.lookup(zip) : null;
  if (!z) return Response.json({ error: "We couldn't find that ZIP code." }, { status: 404 });
  return Response.json({ lat: z.latitude, lng: z.longitude, city: z.city, state: z.state });
}
