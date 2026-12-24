import { admin } from "@/lib/server";
import { sendMail, notificationEmailHtml } from "@/lib/mail";

// Email every alert that was created by the database (new request, accepted, message, ...) but not yet emailed.
// Safe to call as often as you like: each alert is claimed once, so nobody gets a duplicate.
export async function flushNotificationEmails(limit = 40) {
  await flushNotificationPushes();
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
      const res = await sendMail({ to, subject: n.title as string, text, html: notificationEmailHtml({ title: n.title as string, body: n.body as string | null, link: n.link as string | null }) });
      if (!res.ok) await admin.from("notifications").update({ emailed_at: null }).eq("id", n.id); // try again next time
    }
  } catch (e) {
    console.error("flushNotificationEmails failed:", e instanceof Error ? e.message : e);
  }
}

// Send a phone push for every new alert (booking requests, confirmations, messages, ...) that has not been pushed yet.
// Uses Expo's push service, which delivers to iPhone and Android. Each alert is claimed once.
export async function flushNotificationPushes(limit = 40) {
  try {
    const since = new Date(Date.now() - 1 * 86400_000).toISOString();
    const { data } = await admin.from("notifications").select("id").is("pushed_at", null).gt("created_at", since).order("created_at").limit(limit);
    for (const r of data ?? []) {
      const { data: n } = await admin.from("notifications").update({ pushed_at: new Date().toISOString() }).eq("id", r.id).is("pushed_at", null).select("id, user_id, title, body, link").maybeSingle();
      if (!n) continue;
      const { data: toks } = await admin.from("push_tokens").select("token").eq("user_id", n.user_id as string);
      if (!toks?.length) continue;
      const res = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(toks.map((t) => ({ to: t.token, title: n.title, body: n.body ?? undefined, sound: "default", data: { link: n.link ?? null } }))),
      }).catch(() => null);
      const out = (await res?.json().catch(() => null)) as { data?: { status: string; details?: { error?: string } }[] } | null;
      // Forget phones that no longer have the app installed.
      (out?.data ?? []).forEach((d, i) => { if (d.status === "error" && d.details?.error === "DeviceNotRegistered") admin.from("push_tokens").delete().eq("token", toks[i].token).then(() => {}); });
    }
  } catch (e) {
    console.error("flushNotificationPushes failed:", e instanceof Error ? e.message : e);
  }
}
