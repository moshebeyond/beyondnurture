import { admin } from "@/lib/server";
import { notifyAdmins } from "@/lib/mail";

const TOPICS: Record<string, string> = { general: "General question", booking: "A booking", caregiver: "Becoming a caregiver", safety: "Safety concern", other: "Something else" };

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const name = str(b.name, 100), email = str(b.email, 200), message = str(b.message, 2000);
  const topic = TOPICS[str(b.topic, 20)] ?? TOPICS.general;
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || !message) return Response.json({ error: "Please fill in every field." }, { status: 400 });

  // Simple abuse guard: at most 5 messages per sender per hour.
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from("mailbox").select("id", { count: "exact", head: true }).eq("direction", "in").ilike("from_addr", `%${email}%`).gte("created_at", since);
  if ((count ?? 0) >= 5) return Response.json({ error: "Too many messages. Please try again later." }, { status: 429 });

  const subject = `[Contact form] ${topic}`;
  const { error } = await admin.from("mailbox").insert({ direction: "in", from_addr: `${name.replace(/[<>"]/g, "")} <${email}>`, to_addr: "hello@beyondnurture.com", subject, body_text: message });
  if (error) return Response.json({ error: "Could not save." }, { status: 500 });
  await notifyAdmins(`New contact form message: ${topic}`, `From: ${name} <${email}>\n\n${message.slice(0, 500)}\n\nRead and reply: https://beyondnurture.com/admin?tab=mailbox`);
  return Response.json({ ok: true });
}
