"use client";

import { useState } from "react";
import { Btn, Card, Chip, adminApi, day, useAdminData } from "./ui";

type Ag = { id: string; name: string; fee_pct: number | null; status: string; attested_at: string | null; attested_by: string | null; agents: number };
type Inv = { token: string; agency_name: string; email: string | null; fee_pct: number | null; expires_at: string; used_at: string | null };

export function Agencies({ toast }: { toast: (m: string) => void }) {
  const { data, reload } = useAdminData<{ agencies: Ag[]; invites: Inv[] }>("agencies");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [fee, setFee] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const input = "rounded-lg border border-[#BFD3C7] bg-white px-3 py-2";

  async function invite() {
    setBusy(true); setLink("");
    const r = await adminApi<{ link?: string }>("agency_invite", { name, email, fee_pct: fee });
    setBusy(false);
    if (!r.ok) return toast(r.data.error ?? "Could not create the invite.");
    setLink(r.data.link ?? ""); setName(""); setEmail(""); setFee(""); reload();
  }
  async function setFeeFor(a: Ag) {
    const v = window.prompt(`Nurtche fee % for ${a.name} (leave empty for the platform default):`, a.fee_pct == null ? "" : String(a.fee_pct));
    if (v === null) return;
    const r = await adminApi("agency_set", { id: a.id, fee_pct: v.trim() });
    toast(r.ok ? "Fee updated." : (r.data.error ?? "Could not update.")); reload();
  }
  async function toggle(a: Ag) {
    const r = await adminApi("agency_set", { id: a.id, status: a.status === "active" ? "suspended" : "active" });
    toast(r.ok ? "Updated." : (r.data.error ?? "Could not update.")); reload();
  }

  return (
    <div className="space-y-5">
      <Card title="Invite an agency">
        <div className="grid gap-3 sm:grid-cols-3">
          <input className={input} placeholder="Agency name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className={input} placeholder="Contact email (optional)" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className={input} placeholder="Fee % (empty = default)" value={fee} onChange={(e) => setFee(e.target.value)} />
        </div>
        <div className="mt-3"><Btn tone="main" disabled={busy} onClick={invite}>Create invite link</Btn></div>
        {link && <p className="mt-3 break-all rounded-xl bg-[#F1F5EC] p-3 text-sm"><b>One-time link, valid 14 days:</b><br /><span className="select-all">{link}</span></p>}
      </Card>
      <Card title={`Agencies (${data?.agencies.length ?? 0})`}>
        {(data?.agencies ?? []).map((a) => (
          <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF3EE] py-3 first:border-0">
            <div><p className="font-semibold">{a.name}</p><p className="text-sm text-[#5B6B5F]">{a.agents} caregivers · fee {a.fee_pct ?? "default"}% · confirmed {day(a.attested_at)}</p></div>
            <div className="flex items-center gap-2"><Chip tone={a.status === "active" ? "green" : "red"}>{a.status}</Chip><Btn small onClick={() => setFeeFor(a)}>Fee</Btn><Btn small tone="danger" onClick={() => toggle(a)}>{a.status === "active" ? "Suspend" : "Reactivate"}</Btn></div>
          </div>
        ))}
        {!data?.agencies.length && <p className="text-sm text-[#5B6B5F]">No agencies yet.</p>}
      </Card>
      <Card title="Invites">
        {(data?.invites ?? []).map((i) => (
          <div key={i.token} className="flex justify-between border-t border-[#EEF3EE] py-2 text-sm first:border-0"><span>{i.agency_name}{i.email ? ` · ${i.email}` : ""}</span><span>{i.used_at ? <Chip tone="green">used</Chip> : new Date(i.expires_at) < new Date() ? <Chip tone="gray">expired</Chip> : <Chip tone="amber">open</Chip>}</span></div>
        ))}
      </Card>
    </div>
  );
}
