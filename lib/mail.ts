// Resend helpers (receiving + sending). Keys come from env, never from code.
export const MAIL_FROM = process.env.MAIL_FROM ?? "Nurtche <hello@nurtche.com>";

export function htmlToText(html: string) {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function fetchReceived(id: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  const r = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${key}` } });
  if (!r.ok) return null;
  return (await r.json()) as { html?: string | null; text?: string | null; from?: string; to?: string[]; subject?: string; message_id?: string };
}

export type MailFile = { filename: string; content: string }; // content = base64

export async function sendMail(p: { to: string; subject: string; text: string; inReplyTo?: string | null; attachments?: MailFile[] }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false as const, error: "RESEND_API_KEY isn't set yet." };
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: MAIL_FROM,
      to: [p.to],
      subject: p.subject,
      text: p.text,
      ...(p.attachments?.length ? { attachments: p.attachments } : {}),
      ...(p.inReplyTo ? { headers: { "In-Reply-To": p.inReplyTo, References: p.inReplyTo } } : {}),
    }),
  });
  const j = (await r.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!r.ok) return { ok: false as const, error: j.message ?? "Couldn't send the email." };
  return { ok: true as const, id: j.id ?? "" };
}

// Tell every admin by email that something new arrived in the Email tab.
export async function notifyAdmins(subject: string, text: string) {
  try {
    const { admin } = await import("@/lib/server");
    const { data: rows } = await admin.from("admins").select("user_id");
    const emails = new Set<string>();
    for (const r of rows ?? []) {
      const { data } = await admin.auth.admin.getUserById(r.user_id as string);
      if (data.user?.email) emails.add(data.user.email);
    }
    await Promise.all([...emails].map((to) => sendMail({ to, subject, text })));
  } catch {
    // A failed notification must never block saving the message.
  }
}
