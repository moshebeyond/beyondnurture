import { createHmac, timingSafeEqual } from "crypto";
import { admin } from "@/lib/server";
import { fetchReceived, htmlToText, notifyAdmins } from "@/lib/mail";

// Resend signs webhooks with Svix: HMAC-SHA256 over `${id}.${timestamp}.${body}`.
function verify(req: Request, body: string) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  const id = req.headers.get("svix-id");
  const ts = req.headers.get("svix-timestamp");
  const sigs = req.headers.get("svix-signature");
  if (!secret || !id || !ts || !sigs) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest();
  return sigs.split(" ").some((s) => {
    const [v, b64] = s.split(",");
    if (v !== "v1" || !b64) return false;
    const got = Buffer.from(b64, "base64");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verify(req, raw)) return Response.json({ error: "Bad signature." }, { status: 401 });
  const evt = JSON.parse(raw) as { type?: string; data?: { email_id?: string; from?: string; to?: string[]; subject?: string; message_id?: string; created_at?: string } };
  if (evt.type !== "email.received" || !evt.data?.email_id) return Response.json({ ok: true });
  const d = evt.data;
  const full = await fetchReceived(d.email_id!);
  const text = (full?.text ?? "").trim() || (full?.html ? htmlToText(full.html) : "(no content)");
  const row = {
    direction: "in",
    external_id: d.email_id,
    message_id: d.message_id ?? full?.message_id ?? null,
    from_addr: d.from ?? full?.from ?? "",
    to_addr: (d.to ?? full?.to ?? []).join(", "),
    subject: d.subject ?? full?.subject ?? "",
    body_text: text.slice(0, 50000),
    created_at: d.created_at ?? new Date().toISOString(),
  };
  const { data: inserted, error } = await admin.from("mailbox").upsert(row, { onConflict: "external_id", ignoreDuplicates: true }).select("id");
  if (error) return Response.json({ error: "Could not save." }, { status: 500 });
  if (inserted && inserted.length > 0) {
    await notifyAdmins(`New email: ${row.subject || "(no subject)"}`, `From: ${row.from_addr}\n\n${row.body_text.slice(0, 500)}\n\nRead and reply: https://beyondnurture.com/admin?tab=mailbox`);
  }
  return Response.json({ ok: true });
}
