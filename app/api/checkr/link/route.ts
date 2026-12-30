import { admin, getUser } from "@/lib/server";

// Gives a caregiver the private Checkr link for their open background check, so the app can open it directly instead of making them dig through email.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { data } = await admin
    .from("background_checks")
    .select("invitation_url")
    .eq("provider_id", user.id)
    .eq("status", "invitation_sent")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const url = data?.invitation_url as string | null | undefined;
  if (!url || !/^https:\/\/[a-z0-9.-]*checkr\.com\//i.test(url)) return Response.json({ error: "Your link isn't ready yet. Please check your email from Checkr, or try again in a minute." }, { status: 404 });
  return Response.json({ url });
}
