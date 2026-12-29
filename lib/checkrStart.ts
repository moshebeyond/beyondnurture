import { admin } from "@/lib/server";
import { checkrConfigured, defaultPackage, startCheck } from "@/lib/checkr";

export type BeginResult = { ok: true } | { ok: false; error: string; status: number };

// Orders the Checkr check and emails the caregiver their private link. Only called after the caregiver has paid.
export async function beginCheck(userId: string, email: string, state: string): Promise<BeginResult> {
  if (!checkrConfigured()) return { ok: false, error: "Background checks are not turned on yet.", status: 503 };
  const { data: p } = await admin.from("provider_profiles").select("display_name, city, background_status").eq("id", userId).maybeSingle();
  if (!p) return { ok: false, error: "Caregiver profile not found.", status: 404 };
  if (p.background_status === "clear") return { ok: false, error: "Your background check is already clear.", status: 409 };
  if (p.background_status === "invitation_sent" || p.background_status === "pending") return { ok: false, error: "Your background check is already in progress.", status: 409 };
  const { data: prof } = await admin.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  const full = (prof?.full_name || p.display_name || "").trim();
  const [first, ...rest] = full.split(/\s+/);
  const last = rest.join(" ");
  if (!first || !last) return { ok: false, error: "Please add your first and last name in Profile first.", status: 400 };
  const pkgSlug = await defaultPackage();
  if (!pkgSlug) return { ok: false, error: "Background checks are not set up yet.", status: 503 };
  const r = await startCheck({ custom_id: userId, first_name: first, last_name: last, email, package: pkgSlug, state, city: p.city ?? undefined });
  if (!r.ok) { console.error("checkr start failed:", r.error); return { ok: false, error: "We couldn't start your check. Please try again later.", status: 502 }; }
  await admin.from("background_checks").insert({ provider_id: userId, candidate_id: r.candidate_id, invitation_id: r.invitation_id, invitation_url: r.invitation_url, package: pkgSlug, work_state: state, work_city: p.city, status: "invitation_sent", started_by: userId });
  await admin.from("provider_profiles").update({ background_status: "invitation_sent", background_cleared: false }).eq("id", userId);
  return { ok: true };
}
