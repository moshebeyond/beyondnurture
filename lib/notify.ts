import { admin } from "@/lib/server";
import { sendMail } from "@/lib/mail";

// Email every alert that was created by the database (new request, accepted, message, ...) but not yet emailed.
// Safe to call as often as you like: each alert is claimed once, so nobody gets a duplicate.
export async function flushNotificationEmails(limit = 40) {
  try {
    const since = new Date(Date.now() - 3 * 86400_000).toISOString();
    const { data } = await admin.from("notifications").select("id").eq("email", true).is("emailed_at", null).gt("created_at", since).order("created_at").limit(limit);
    for (const r of data ?? []) {
      const { data: n } = await admin.from("notifications").update({ emailed_at: new Date().toISOString() }).eq("id", r.id).is("emailed_at", null).select("id, user_id, title, body, link").maybeSingle();
      if (!n) continue;
      const { data: u } = await admin.auth.admin.getUserById(n.user_id as string);
      const to = u.user?.email;
      if (!to) continue;
      const text = `${n.body ? `${n.body}\n\n` : ""}${n.link ? `Open it here: https://nurtche.com${n.link}\n\n` : ""}Nurtche`;
      const res = await sendMail({ to, subject: n.title as string, text });
      if (!res.ok) await admin.from("notifications").update({ emailed_at: null }).eq("id", n.id); // try again next time
    }
  } catch (e) {
    console.error("flushNotificationEmails failed:", e instanceof Error ? e.message : e);
  }
}
