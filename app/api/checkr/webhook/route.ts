import { admin } from "@/lib/server";
import { getCandidateReportId, getReport, reportUrl, validSignature } from "@/lib/checkr";

type Obj = { id?: string; candidate_id?: string; status?: string; result?: string | null; report_id?: string; estimated_completion_time?: string | null; invitation_url?: string };
type Evt = { id?: string; type?: string; data?: { object?: Obj } };

// Checkr calls this when an invitation is created or completed and when a report finishes.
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

  if (type === "invitation.created") {
    await admin.from("background_checks").update({ status: "invitation_sent", invitation_id: obj.id ?? undefined, invitation_url: obj.invitation_url ?? undefined, updated_at: now }).eq("id", row.id);
    await setProfile("invitation_sent");
  } else if (type === "invitation.completed") {
    // The candidate finished the form: the report is now running.
    const reportId = obj.report_id ?? (await getCandidateReportId(candidateId));
    const rep = reportId ? await getReport(reportId) : null;
    await admin.from("background_checks").update({ status: "pending", report_id: reportId, report_url: reportId ? reportUrl(reportId) : null, eta: rep?.estimated_completion_time ?? null, updated_at: now }).eq("id", row.id);
    await setProfile("pending");
  } else if (type === "report.completed" || type === "report.updated") {
    const reportId = obj.id;
    const result = obj.result ?? null;
    if (obj.status === "complete" || type === "report.completed") {
      if (result === "clear") {
        await admin.from("background_checks").update({ status: "clear", result, report_id: reportId, report_url: reportId ? reportUrl(reportId) : null, updated_at: now }).eq("id", row.id);
        await setProfile("clear", true);
      } else {
        // "Consider" is not a rejection: it stays Pending until an admin reviews the report.
        await admin.from("background_checks").update({ status: "pending", result, report_id: reportId, report_url: reportId ? reportUrl(reportId) : null, updated_at: now }).eq("id", row.id);
        await setProfile("pending");
      }
    }
  } else if (type === "report.canceled" || type === "invitation.expired") {
    await admin.from("background_checks").update({ status: "canceled", updated_at: now }).eq("id", row.id);
    await setProfile("not_started");
  }
  return Response.json({ ok: true });
}
