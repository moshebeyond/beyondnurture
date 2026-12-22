import { createHmac, timingSafeEqual } from "crypto";

// Checkr API helpers. Staging is used unless CHECKR_ENV=production, so a test key can never touch live data by accident.
const production = process.env.CHECKR_ENV === "production";
export const CHECKR_API = production ? "https://api.checkr.com/v1" : "https://api.checkr-staging.com/v1";
export const CHECKR_DASHBOARD = production ? "https://dashboard.checkr.com" : "https://dashboard.checkrhq-staging.net";
export const DEFAULT_PACKAGE = process.env.CHECKR_PACKAGE || "";

// The package to order when none is chosen: CHECKR_PACKAGE if set, else the account's "essential" package, else its first package.
export async function defaultPackage(): Promise<string> {
  if (DEFAULT_PACKAGE) return DEFAULT_PACKAGE;
  const { packages } = await listNodesAndPackages();
  return (packages.find((p) => /essential/i.test(p.slug) || /essential/i.test(p.name)) ?? packages[0])?.slug ?? "";
}

export function checkrConfigured() {
  return !!process.env.CHECKR_API_KEY;
}

async function call<T = Record<string, unknown>>(method: "GET" | "POST", path: string, body?: Record<string, unknown>, idempotencyKey?: string): Promise<{ ok: boolean; status: number; data: T }> {
  const key = process.env.CHECKR_API_KEY ?? "";
  const res = await fetch(`${CHECKR_API}${path}`, {
    method,
    headers: { Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}`, "Content-Type": "application/json", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

export type CheckrNode = { custom_id: string; name: string; packages?: string[] };
export type CheckrPackage = { slug: string; name: string };

// Step 1.1 / 1.2: nodes (only if the account has any) and the packages that can be ordered.
export async function listNodesAndPackages() {
  const n = await call<{ data?: { custom_id: string; name: string; packages?: string[] }[] }>("GET", "/nodes?include=packages");
  const nodes: CheckrNode[] = n.ok ? (n.data.data ?? []).map((x) => ({ custom_id: x.custom_id, name: x.name, packages: x.packages })) : [];
  const p = await call<{ data?: { slug: string; name: string }[] }>("GET", "/packages");
  const packages: CheckrPackage[] = p.ok ? (p.data.data ?? []).map((x) => ({ slug: x.slug, name: x.name })) : [];
  return { nodes, packages, ok: p.ok, status: p.status };
}

export type StartInput = { first_name: string; last_name: string; email: string; package: string; state: string; city?: string; node?: string; custom_id?: string };

// Steps 1.4 and 1.5: create the candidate, then the invitation. Checkr collects the SSN and consent on its own hosted page.
export async function startCheck(i: StartInput) {
  const loc = { country: "US", state: i.state, ...(i.city ? { city: i.city } : {}) };
  // Checkr advises against sending no_middle_name (it locks the field on the invitation) and against sending SSN, license or birth date.
  // The idempotency key stops a double click from creating two candidates (a one-minute window).
  const idem = `nurtche-${i.custom_id ?? i.email}-${new Date().toISOString().slice(0, 16)}`;
  const cand = await call<{ id?: string; error?: string }>("POST", "/candidates", { first_name: i.first_name, last_name: i.last_name, email: i.email, work_locations: [loc], ...(i.custom_id ? { custom_id: i.custom_id } : {}), ...(i.node ? { node: i.node } : {}) }, idem);
  if (!cand.ok || !cand.data.id) return { ok: false as const, error: `Checkr could not create the candidate (${cand.status}).` };
  const inv = await call<{ id?: string; invitation_url?: string; error?: string }>("POST", "/invitations", { candidate_id: cand.data.id, package: i.package, work_locations: [loc], ...(i.node ? { node: i.node } : {}) });
  if (!inv.ok || !inv.data.id) return { ok: false as const, error: `Checkr could not create the invitation (${inv.status}).` };
  return { ok: true as const, candidate_id: cand.data.id, invitation_id: inv.data.id, invitation_url: inv.data.invitation_url ?? null };
}

export async function getCandidateReportId(candidateId: string): Promise<string | null> {
  const r = await call<{ report_ids?: string[] }>("GET", `/candidates/${candidateId}`);
  return r.ok ? r.data.report_ids?.[0] ?? null : null;
}

export async function getReport(reportId: string) {
  const r = await call<{ id?: string; status?: string; result?: string | null; estimated_completion_time?: string | null; package?: string }>("GET", `/reports/${reportId}`);
  return r.ok ? r.data : null;
}

export const reportUrl = (reportId: string) => `${CHECKR_DASHBOARD}/reports/${reportId}`;

// Checkr signs the raw body with HMAC-SHA256 using your API key and sends it in X-Checkr-Signature.
export function validSignature(raw: string, header: string | null) {
  const key = process.env.CHECKR_API_KEY;
  if (!key || !header) return false;
  const want = createHmac("sha256", key).update(raw).digest("hex");
  const a = Buffer.from(want), b = Buffer.from(header.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}
