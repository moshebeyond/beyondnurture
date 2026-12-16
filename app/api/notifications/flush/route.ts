import { getUser } from "@/lib/server";
import { flushNotificationEmails } from "@/lib/notify";

// Any logged-in page can ask us to send the alert emails that are waiting.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  await flushNotificationEmails();
  return Response.json({ ok: true });
}
