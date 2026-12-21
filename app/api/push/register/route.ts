import { admin, getUser } from "@/lib/server";

// The phone app saves its push token here. A phone that switches accounts moves its token to the new account.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { token?: string; platform?: string; remove?: boolean };
  const token = String(b.token ?? "");
  if (!/^(Expo|Exponent)PushToken\[[\w-]+\]$/.test(token)) return Response.json({ error: "Bad token." }, { status: 400 });
  if (b.remove) await admin.from("push_tokens").delete().eq("token", token).eq("user_id", user.id);
  else await admin.from("push_tokens").upsert({ token, user_id: user.id, platform: String(b.platform ?? "").slice(0, 20), updated_at: new Date().toISOString() }, { onConflict: "token" });
  return Response.json({ ok: true });
}
