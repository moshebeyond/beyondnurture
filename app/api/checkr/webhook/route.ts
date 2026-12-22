import { admin } from "@/lib/server";
import { getCandidateReportId, getReport, reportUrl, validSignature } from "@/lib/checkr";

type Obj = { id?: string; candidate_id?: string; status?: string; result?: string | null; assessment?: string | null; adjudication?: string | null; includes_canceled?: boolean; report_id?: string; estimated_completion_time?: string | null; invitation_url?: string };
type Evt = { id?: string; type?: string; data?: { object?: Obj } };

// Checkr calls this for the whole life of an invitation and report. Status mapping follows Checkr's API Integration Guidance:
// "assessment" (Checkr Assess) wins over "result" when it has a value; "engaged" and the adverse action events come from the adjudication step.
export async function POST(req: Request) {
  const raw = await req.text();
  if (!validSignature(raw, req.headers.get("x-checkr-signature"))) return Response.json({ error: "Bad signature." }, { status: 401 });
  const evt = JSON.parse(raw) as Evt;
  const type = evt.type ?? "";
  const obj = evt.data?.object ?? {};

  // Checkr may deliver an event more than once; handle each id once.
  if (evt.id) {
    const { error } = await admin.from("checkr_events").insert({ id: evt.id, type });
    if (error) return Response.json({ ok: true, duplicate: true });
  }

  const candidateId = obj.candidate_id;
  if (!candidateId) return Response.json({ ok: true, ignored: true });
  const { data: row } = await admin.from("background_checks").select("id, provider_id").eq("candidate_id", candidateId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!row) return Response.json({ ok: true, ignored: true });

  const now = new Date().toISOString();
  const setProfile = (status: string, cleared = false) => admin.from("provider_profiles").update({ background_status: status, background_cleared: cleared }).eq("id", row.provider_id);
  const link = obj.id ? { report_id: obj.id, report_url: reportUrl(obj.id) } : {};
  const fields = { report_status: obj.status ?? null, result: obj.result ?? null, assessment: obj.assessment ?? null, adjudication: obj.adjudication ?? null, includes_canceled: obj.includes_canceled === true };
  const update = (status: string, extra: Record<string, unknown> = {}) => admin.from("background_checks").update({ status, updated_at: now, ...extra }).eq("id", row.id);

  if (type === "invitation.created") {
    await update("invitation_sent", { invitation_id: obj.id ?? undefined, invitation_url: obj.invitation_url ?? undefined });
    await setProfile("invitation_sent");
  } else if (type === "invitation.completed") {
    // The candidate finished the form: the report is now running.
    const reportId = obj.report_id ?? (await getCandidateReportId(candidateId));
    const rep = reportId ? await getReport(reportId) : null;
    await update("pending", { report_id: reportId, report_url: reportId ? reportUrl(reportId) : null, eta: rep?.estimated_completion_time ?? null });
    await setProfile("pending");
  } else if (type === "invitation.expired" || type === "invitation.deleted") {
    await update("canceled");
    await setProfile("not_started");
  } else if (type === "report.completed") {
    // Use the Assess value when there is one, else the raw result.
    const outcome = obj.assessment || obj.result || null;
    const canceled = obj.includes_canceled === true;
    if (outcome && /^(clear|eligible)$/.test(outcome) && !canceled) {
      await update("clear", { ...link, ...fields });
      await setProfile("clear", true);
    } else if (!outcome) {
      // Completed with every screening canceled ("Complete Now" before anything finished): nothing was checked.
      await update("canceled", { ...link, ...fields });
      await setProfile("review");
    } else {
      // Consider, review/escalated, or clear with canceled screenings: an admin adjudicates in the Checkr dashboard.
      await update("review", { ...link, ...fields });
      await setProfile("review");
    }
  } else if (type === "report.engaged") {
    // The adjudicator engaged the candidate: they are cleared to work.
    await update("clear", { ...link, ...fields });
    await setProfile("clear", true);
  } else if (type === "report.pre_adverse_action") {
    await update("pre_adverse_action", { ...link, ...fields });
    await setProfile("review");
  } else if (type === "report.post_adverse_action") {
    await update("not_eligible", { ...link, ...fields });
    await setProfile("not_eligible");
  } else if (type === "report.suspended") {
    await update("suspended", { ...link, report_status: "suspended" });
    await setProfile("pending");
  } else if (type === "report.resumed" || type === "report.created") {
    await update("pending", { ...link, report_status: "pending" });
    await setProfile("pending");
  } else if (type === "report.disputed") {
    await update("disputed", { ...link, report_status: "dispute" });
    await setProfile("review");
  } else if (type === "report.canceled") {
    await update("canceled", { ...link, report_status: "canceled" });
    await setProfile("not_started");
  } else if (type === "report.updated") {
    // The estimated completion time arrives as an update.
    if (obj.estimated_completion_time) await admin.from("background_checks").update({ eta: obj.estimated_completion_time, updated_at: now }).eq("id", row.id);
  }
  return Response.json({ ok: true });
}
