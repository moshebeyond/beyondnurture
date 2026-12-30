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

export async function sendMail(p: { to: string; subject: string; text: string; html?: string; inReplyTo?: string | null; attachments?: MailFile[] }) {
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
      ...(p.html ? { html: p.html } : {}),
      ...(p.attachments?.length ? { attachments: p.attachments } : {}),
      ...(p.inReplyTo ? { headers: { "In-Reply-To": p.inReplyTo, References: p.inReplyTo } } : {}),
    }),
  });
  const j = (await r.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!r.ok) return { ok: false as const, error: j.message ?? "Couldn't send the email." };
  return { ok: true as const, id: j.id ?? "" };
}


const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// The branded HTML wrapper for every alert email: green header, white card, one clear button, business footer.
export function notificationEmailHtml(p: { title: string; body?: string | null; link?: string | null }) {
  const paras = (p.body ?? "").split(/\n{2,}/).map((t) => t.trim()).filter(Boolean)
    .map((t) => `<p style="margin:0 0 14px;font-size:16px;line-height:24px;color:#33433A;">${esc(t).replace(/\n/g, "<br>")}</p>`).join("");
  const url = p.link ? `https://nurtche.com${p.link}` : "https://nurtche.com";
  return `<!doctype html><html><body style="margin:0;padding:0;background:#FBF8F2;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(p.body ?? p.title).slice(0, 120)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FBF8F2;padding:28px 12px;">
<tr><td align="center">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;">
    <tr><td style="padding:0 4px 16px;font-family:Georgia,'Times New Roman',serif;font-size:28px;color:#107C65;letter-spacing:.2px;">Nurtche</td></tr>
    <tr><td style="background:#ffffff;border:1px solid #D9DFCB;border-radius:20px;padding:30px 28px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <h1 style="margin:0 0 16px;font-size:24px;line-height:30px;color:#0B2B22;">${esc(p.title)}</h1>
      ${paras}
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0 6px;"><tr><td style="background:#107C65;border-radius:999px;"><a href="${esc(url)}" style="display:inline-block;padding:15px 30px;font-size:17px;font-weight:700;color:#ffffff;text-decoration:none;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">Open in Nurtche</a></td></tr></table>
    </td></tr>
    <tr><td style="padding:18px 8px 0;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:18px;color:#6B7A70;text-align:center;">
      You are receiving this because of activity on your Nurtche account.<br>
      Nurtche Inc &middot; 193 Bates Dr, Monsey, NY 10952 &middot; <a href="mailto:hello@nurtche.com" style="color:#6B7A70;">hello@nurtche.com</a>
    </td></tr>
  </table>
</td></tr></table></body></html>`;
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

type SentRow = { id: string; from?: string; to?: string[] | string; subject?: string; created_at?: string; last_event?: string };
type SentFull = SentRow & { html?: string | null; text?: string | null };

// Sent mail that didn't go through the admin screen (outreach etc.) still lives at Resend. Returns rows ready for the mailbox table.
export async function fetchSentNotIn(known: Set<string>, max = 25) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return [];
  const h = { Authorization: `Bearer ${key}` };
  const l = await fetch("https://api.resend.com/emails?limit=100", { headers: h });
  if (!l.ok) return [];
  const list = ((await l.json()) as { data?: SentRow[] }).data ?? [];
  const todo = list.filter((x) => x.id && !known.has(x.id)).slice(0, max);
  const rows = await Promise.all(todo.map(async (x) => {
    const r = await fetch(`https://api.resend.com/emails/${encodeURIComponent(x.id)}`, { headers: h });
    if (!r.ok) return null;
    const f = (await r.json()) as SentFull;
    const text = (f.text ?? "").trim() || (f.html ? htmlToText(f.html) : "(no content)");
    const to = Array.isArray(f.to) ? f.to.join(", ") : f.to ?? "";
    return { direction: "out", external_id: f.id, from_addr: f.from ?? "hello@nurtche.com", to_addr: to, subject: f.subject ?? "", body_text: text.slice(0, 50000), is_read: true, created_at: f.created_at ?? new Date().toISOString() };
  }));
  return rows.filter((x): x is NonNullable<typeof x> => !!x);
}
