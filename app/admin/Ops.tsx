"use client";

import { useState } from "react";
import { Btn, Card, Chip, Drawer, KV, Loading, Table, adminApi, cents, day, field, useAdminData, when } from "./ui";
import { SERVICES, type Service } from "@/lib/supabase";
import { badgeName } from "@/lib/media";

type Props = { hide: boolean; toast: (m: string) => void; go: (t: string) => void };
const svc = (s: string) => SERVICES[s as Service] ?? s;

type BkRow = { id: string; customer: string; customer_email: string; provider: string; provider_id: string; customer_id: string; starts_at: string; hours: number; status: string; payment_status: string; amount_cents: number | null; fee_cents: number | null; tax_cents: number | null; service: string; hourly_rate: number | null; notes: string | null; created_at: string; payment_intent_id: string | null; transfer_id: string | null; release_after: string | null; paid_at: string | null; cancel_hours: number | null };

export function Bookings({ hide, toast }: Props) {
  const { data, error, loading, reload } = useAdminData<{ rows: BkRow[] }>("bookings", { hideSamples: hide });
  const [open, setOpen] = useState<BkRow | null>(null);
  const act = async (what: string, msg: string) => {
    if (!open) return;
    if (["cancel", "refund"].includes(what) && !confirm(what === "refund" ? "Refund the customer in full and cancel this booking?" : "Cancel this booking?")) return;
    const r = await adminApi<{ result?: string }>("booking_action", { id: open.id, what });
    toast(r.ok ? (r.data.result ? `${msg}: ${r.data.result}` : msg) : r.data.error ?? "Failed");
    if (r.ok) { setOpen(null); reload(); }
  };
  return (
    <div>
      <h1 className="font-display mb-4 text-4xl">Bookings</h1>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <Table<BkRow>
          rows={data.rows}
          onRow={setOpen}
          searchText={(r) => `${r.customer} ${r.customer_email} ${r.provider} ${r.service} ${r.id}`}
          filters={[
            { label: "Requested", test: (r) => r.status === "requested" },
            { label: "Confirmed", test: (r) => r.status === "confirmed" },
            { label: "Completed", test: (r) => r.status === "completed" },
            { label: "Cancelled", test: (r) => r.status === "cancelled" },
            { label: "Awaiting payout", test: (r) => r.status === "completed" && r.payment_status === "paid" },
            { label: "Refunded", test: (r) => r.payment_status === "refunded" },
          ]}
          cols={[
            { key: "starts_at", label: "When", render: (r) => when(r.starts_at) },
            { key: "customer", label: "Customer" },
            { key: "provider", label: "Caregiver" },
            { key: "service", label: "Service", render: (r) => svc(r.service) },
            { key: "hours", label: "Hrs" },
            { key: "amount_cents", label: "Total", render: (r) => cents(r.amount_cents), right: true },
            { key: "fee_cents", label: "Fee", render: (r) => cents(r.fee_cents), right: true },
            { key: "status", label: "Status", render: (r) => <Chip>{r.status}</Chip> },
            { key: "payment_status", label: "Payment", render: (r) => <Chip>{r.payment_status}</Chip> },
          ]}
        />
      )}
      {open && (
        <Drawer title={`Booking · ${svc(open.service)}`} onClose={() => setOpen(null)}>
          <Card>
            <KV rows={[
              ["Customer", `${open.customer} (${open.customer_email})`], ["Caregiver", open.provider], ["Starts", when(open.starts_at)], ["Length", `${open.hours} hours at $${open.hourly_rate ?? "?"}/hr`],
              ["Total charged", cents(open.amount_cents)], ["Platform fee", cents(open.fee_cents)], ["Tax", cents(open.tax_cents)], ["Caregiver gets", cents((open.amount_cents ?? 0) - (open.fee_cents ?? 0))],
              ["Status", <Chip key="s">{open.status}</Chip>], ["Payment", <Chip key="p">{open.payment_status}</Chip>], ["Notes from customer", open.notes], ["Created", when(open.created_at)], ["Paid", when(open.paid_at)],
              ["Payout after", when(open.release_after)], ["Stripe payment", open.payment_intent_id], ["Stripe transfer", open.transfer_id], ["Free cancel window", `${open.cancel_hours ?? "—"} hours`], ["Booking ID", open.id],
            ]} />
            <div className="mt-4 flex flex-wrap gap-2">
              {open.status === "confirmed" && <Btn onClick={() => act("complete", "Marked complete")}>Mark complete</Btn>}
              {open.status === "completed" && open.payment_status === "paid" && <Btn tone="main" onClick={() => act("release", "Payout")}>Pay caregiver now</Btn>}
              {open.payment_status === "paid" && <Btn tone="danger" onClick={() => act("refund", "Refunded")}>Refund customer</Btn>}
              {["requested", "confirmed"].includes(open.status) && <Btn tone="danger" onClick={() => act("cancel", "Cancelled")}>Cancel booking</Btn>}
            </div>
          </Card>
        </Drawer>
      )}
    </div>
  );
}

type RvRow = { id: string; kind: string; customer: string; provider: string; rating: number; comment: string | null; created_at: string };
export function Reviews({ hide, toast }: Props) {
  const { data, error, loading, reload } = useAdminData<{ rows: RvRow[] }>("reviews", { hideSamples: hide });
  return (
    <div>
      <h1 className="font-display mb-4 text-4xl">Reviews</h1>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <Table<RvRow>
          rows={data.rows}
          searchText={(r) => `${r.customer} ${r.provider} ${r.comment}`}
          filters={[{ label: "About caregivers", test: (r) => r.kind === "caregiver" }, { label: "About customers", test: (r) => r.kind === "customer" }, { label: "Low (1–2★)", test: (r) => r.rating <= 2 }]}
          cols={[
            { key: "created_at", label: "Date", render: (r) => day(r.created_at) },
            { key: "kind", label: "About", render: (r) => <Chip tone={r.kind === "caregiver" ? "blue" : "amber"}>{r.kind}</Chip> },
            { key: "customer", label: "Customer" },
            { key: "provider", label: "Caregiver" },
            { key: "rating", label: "Rating", render: (r) => <span className="text-[#E0A21F]">{"★".repeat(r.rating)}</span> },
            { key: "comment", label: "Comment", render: (r) => <span className="line-clamp-2 max-w-md">{r.comment}</span> },
            { key: "x", label: "", render: (r) => <Btn small tone="danger" onClick={async () => { if (!confirm("Delete this review permanently?")) return; const x = await adminApi("delete_review", { id: r.id, kind: r.kind }); toast(x.ok ? "Deleted." : x.data.error ?? "Failed"); reload(); }}>Delete</Btn> },
          ]}
        />
      )}
    </div>
  );
}

type CvRow = { id: string; customer: string; provider: string; count: number; last: string; last_at: string };
export function Conversations({ hide }: Props) {
  const { data, error, loading } = useAdminData<{ rows: CvRow[] }>("conversations", { hideSamples: hide });
  const [open, setOpen] = useState<CvRow | null>(null);
  return (
    <div>
      <h1 className="font-display mb-4 text-4xl">Conversations</h1>
      <p className="mb-3 rounded-xl bg-[#FCEBCB] p-3 text-sm text-[#6B4500]">Private messages between customers and caregivers. Opening one is recorded in the audit log. Only read them to handle a complaint or report.</p>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <Table<CvRow>
          rows={data.rows}
          onRow={setOpen}
          searchText={(r) => `${r.customer} ${r.provider}`}
          cols={[
            { key: "customer", label: "Customer" }, { key: "provider", label: "Caregiver" }, { key: "count", label: "Messages" },
            { key: "last", label: "Last message", render: (r) => <span className="line-clamp-1 max-w-sm">{r.last}</span> }, { key: "last_at", label: "When", render: (r) => when(r.last_at) },
          ]}
        />
      )}
      {open && <Thread c={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
function Thread({ c, onClose }: { c: CvRow; onClose: () => void }) {
  const { data, error, loading, reload } = useAdminData<{ rows: { id: string; sender_id: string; body: string; created_at: string }[] }>("conversation", { id: c.id });
  return (
    <Drawer title={`${c.customer} ↔ ${c.provider}`} onClose={onClose}>
      <Loading error={error} loading={loading && !data} />
      <div className="grid gap-2">
        {data?.rows.map((m) => (
          <div key={m.id} className="rounded-xl bg-white p-3">
            <p className="text-xs text-[#5B6B5F]">{when(m.created_at)}</p>
            <p>{m.body}</p>
            <button className="mt-1 text-xs font-semibold text-[#B4421A] underline" onClick={async () => { if (!confirm("Delete this message?")) return; await adminApi("delete_message", { id: m.id }); reload(); }}>Delete message</button>
          </div>
        ))}
        {data && data.rows.length === 0 && <p className="text-[#5B6B5F]">No messages.</p>}
      </div>
    </Drawer>
  );
}

type Inbox = { contact: { id: string; name: string; email: string; topic: string; message: string; created_at: string }[]; waitlist: { id: string; email: string; role: string; created_at: string }[] };
export function InboxTab({ toast }: Props) {
  const { data, error, loading, reload } = useAdminData<Inbox>("inbox");
  const del = async (table: string, id: string) => { if (!confirm("Delete this entry?")) return; const r = await adminApi("delete_inbox", { table, id }); toast(r.ok ? "Deleted." : r.data.error ?? "Failed"); reload(); };
  return (
    <div className="grid gap-6">
      <h1 className="font-display text-4xl">Inbox</h1>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <>
          <Card title={`Contact form messages (${data.contact.length})`}>
            <div className="grid gap-3">
              {data.contact.map((m) => (
                <div key={m.id} className="rounded-xl border border-[#D5DFD6] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2"><b>{m.name}</b><span className="text-sm text-[#5B6B5F]">{when(m.created_at)}</span></div>
                  <p className="text-sm"><a className="text-[#107C65] underline" href={`mailto:${m.email}?subject=Re: ${encodeURIComponent(m.topic ?? "Your message")}`}>{m.email}</a> · <Chip tone="blue">{m.topic}</Chip></p>
                  <p className="mt-2 whitespace-pre-line">{m.message}</p>
                  <div className="mt-2 flex gap-2"><a className="rounded-lg bg-[#107C65] px-3 py-1 text-sm font-semibold text-white" href={`mailto:${m.email}?subject=Re: ${encodeURIComponent(m.topic ?? "Your message")}`}>Reply by email</a><Btn small tone="danger" onClick={() => del("contact_messages", m.id)}>Delete</Btn></div>
                </div>
              ))}
              {data.contact.length === 0 && <p className="text-[#5B6B5F]">No messages.</p>}
            </div>
          </Card>
          <Card title={`Waitlist (${data.waitlist.length})`}>
            <Table
              rows={data.waitlist}
              searchText={(r) => `${r.email} ${r.role}`}
              cols={[{ key: "email", label: "Email" }, { key: "role", label: "Role" }, { key: "created_at", label: "Signed up", render: (r) => day(r.created_at) }, { key: "x", label: "", render: (r) => <Btn small tone="danger" onClick={() => del("waitlist", r.id)}>Delete</Btn> }]}
            />
          </Card>
        </>
      )}
    </div>
  );
}

type StRow = { id: string; name: string | null; quantity: number; ship_name: string; street: string; city: string; state: string; zip: string; status: string; created_at: string };
export function Stickers({ toast }: Props) {
  const { data, error, loading, reload } = useAdminData<{ rows: StRow[] }>("stickers");
  const set = async (id: string, status: string) => { const r = await adminApi("set_sticker", { id, status }); toast(r.ok ? "Updated." : r.data.error ?? "Failed"); reload(); };
  return (
    <div>
      <h1 className="font-display mb-4 text-4xl">Bumper sticker orders</h1>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <Table<StRow>
          rows={data.rows}
          searchText={(r) => `${r.name} ${r.ship_name} ${r.city} ${r.zip}`}
          filters={[{ label: "New", test: (r) => r.status === "new" || r.status === "pending" }, { label: "Printed", test: (r) => r.status === "printed" }, { label: "Shipped", test: (r) => r.status === "shipped" }]}
          cols={[
            { key: "created_at", label: "Ordered", render: (r) => day(r.created_at) },
            { key: "name", label: "Caregiver" },
            { key: "quantity", label: "Qty" },
            { key: "ship_name", label: "Ship to", render: (r) => <div>{r.ship_name}<div className="text-xs text-[#5B6B5F]">{r.street}, {r.city}, {r.state} {r.zip}</div></div> },
            { key: "status", label: "Status", render: (r) => (
              <select className="rounded-lg border border-[#BFD3C7] bg-white px-2 py-1" value={r.status} onChange={(e) => set(r.id, e.target.value)}>
                {["new", "pending", "printed", "shipped", "cancelled"].map((s) => <option key={s}>{s}</option>)}
              </select>
            ) },
          ]}
        />
      )}
    </div>
  );
}
void field;

type MediaRow = { id: string; kind: "video" | "badge"; badge_type: string | null; label: string | null; status: string; reject_reason: string | null; created_at: string; caregiver: string; provider_id: string; url: string | null; isPdf: boolean };

export function Approvals({ toast }: Pick<Props, "toast">) {
  const { data, error, loading, reload } = useAdminData<{ rows: MediaRow[] }>("media_queue");
  const [open, setOpen] = useState<MediaRow | null>(null);
  const [reason, setReason] = useState("");
  async function decide(r: MediaRow, decision: "approved" | "rejected") {
    const res = await adminApi("review_media", { id: r.id, decision, reason });
    if (!res.ok) return toast(res.data.error ?? "Could not save.");
    toast(decision === "approved" ? "Approved." : "Rejected."); setOpen(null); setReason(""); reload();
  }
  return (
    <div className="grid gap-4">
      <Loading error={error} loading={loading && !data} />
      <h1 className="font-display text-4xl">Approvals</h1>
      <p className="-mt-2 text-sm text-[#5B6B5F]">Intro videos and badge certificates. Nothing shows on a profile until you approve it.</p>
      <Table<MediaRow>
        rows={data?.rows ?? []}
        onRow={(r) => { setOpen(r); setReason(""); }}
        filters={[{ label: "Waiting", test: (r) => r.status === "pending" }, { label: "Approved", test: (r) => r.status === "approved" }, { label: "Rejected", test: (r) => r.status === "rejected" }]}
        searchText={(r) => r.caregiver}
        cols={[
          { key: "caregiver", label: "Caregiver" },
          { key: "kind", label: "What", render: (r) => (r.kind === "video" ? "Intro video" : badgeName(r.badge_type, r.label)) },
          { key: "status", label: "Status", render: (r) => <Chip>{r.status}</Chip> },
          { key: "created_at", label: "Sent", render: (r) => day(r.created_at) },
        ]}
        empty="Nothing here yet."
      />
      {open && (
        <Drawer title={open.kind === "video" ? "Intro video" : badgeName(open.badge_type, open.label)} onClose={() => setOpen(null)}>
          <KV rows={[["Caregiver", open.caregiver], ["Status", <Chip key="s">{open.status}</Chip>], ["Sent", when(open.created_at)]]} />
          <div className="mt-4">
            {!open.url ? <p className="text-sm text-red-700">File not found.</p> : open.kind === "video" ? <video src={open.url} controls className="w-full rounded-xl bg-black" /> : open.isPdf ? <a href={open.url} target="_blank" rel="noreferrer" className="font-semibold text-[#107C65] underline">Open the PDF</a> : /* eslint-disable-next-line @next/next/no-img-element */ <img src={open.url} alt="Certificate" className="w-full rounded-xl border border-[#D6DED6]" />}
          </div>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason, shown to the caregiver if rejected" className="mt-4 w-full rounded-xl border border-[#D6DED6] px-3 py-2" />
          <div className="mt-3 flex gap-2"><Btn tone="main" onClick={() => decide(open, "approved")}>Approve</Btn><Btn tone="danger" onClick={() => decide(open, "rejected")}>Reject</Btn></div>
        </Drawer>
      )}
    </div>
  );
}

// ---------- Email (hello@ mailbox) ----------
type MailRow = { id: string; direction: "in" | "out"; message_id: string | null; from_addr: string; to_addr: string; subject: string; body_text: string | null; is_read: boolean; created_at: string };
type MailData = { mail: MailRow[]; sendReady: boolean; receiveReady: boolean };
const addrOf = (s: string) => (s.match(/<([^>]+)>/)?.[1] ?? s).trim();

export function Mailbox({ toast, refreshBadges }: Pick<Props, "toast"> & { refreshBadges?: () => void }) {
  const { data, error, loading, reload } = useAdminData<MailData>("mailbox");
  const [open, setOpen] = useState<MailRow | null>(null);
  const [compose, setCompose] = useState<{ to: string; subject: string; inReplyTo: string | null } | null>(null);
  const [view, setView] = useState<"in" | "out">("in");

  const show = async (m: MailRow) => {
    setOpen(m);
    if (m.direction === "in" && !m.is_read) { await adminApi("mailbox_read", { id: m.id }); reload(); refreshBadges?.(); }
  };
  const del = async (m: MailRow) => {
    if (!confirm("Delete this email?")) return;
    const r = await adminApi("mailbox_delete", { id: m.id });
    toast(r.ok ? "Deleted." : r.data.error ?? "Failed");
    setOpen(null); reload(); refreshBadges?.();
  };
  const rows = (data?.mail ?? []).filter((m) => m.direction === view);
  const unread = (data?.mail ?? []).filter((m) => m.direction === "in" && !m.is_read).length;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl">Email <span className="text-xl text-[#5B6B5F]">hello@nurtche.com</span></h1>
        <Btn tone="main" onClick={() => setCompose({ to: "", subject: "", inReplyTo: null })}>New email</Btn>
      </div>
      <Loading error={error} loading={loading && !data} />
      {data && (!data.receiveReady || !data.sendReady) && (
        <div className="rounded-2xl border border-[#F0C98A] bg-[#FFF6E3] p-4 text-sm">
          <b>Setup not finished.</b> {!data.receiveReady && "Receiving is waiting on RESEND_WEBHOOK_SECRET. "}{!data.sendReady && "Sending is waiting on RESEND_API_KEY. "}Add them in Vercel, then redeploy.
        </div>
      )}
      {data && (
        <Card
          title={view === "in" ? `Inbox${unread ? ` (${unread} unread)` : ""}` : "Sent"}
          right={<div className="flex gap-2"><Btn small tone={view === "in" ? "main" : "line"} onClick={() => setView("in")}>Inbox</Btn><Btn small tone={view === "out" ? "main" : "line"} onClick={() => setView("out")}>Sent</Btn></div>}
        >
          <div className="grid gap-1">
            {rows.map((m) => (
              <button key={m.id} onClick={() => show(m)} className={`grid gap-0.5 rounded-xl border border-[#D5DFD6] px-4 py-3 text-left hover:bg-[#EEF3EE] ${m.direction === "in" && !m.is_read ? "bg-white font-semibold" : "bg-[#F8FAF8]"}`}>
                <span className="flex flex-wrap items-center justify-between gap-2"><span>{m.direction === "in" ? addrOf(m.from_addr) : `To: ${m.to_addr}`}</span><span className="text-sm font-normal text-[#5B6B5F]">{when(m.created_at)}</span></span>
                <span>{m.subject || "(no subject)"}</span>
                <span className="line-clamp-1 text-sm font-normal text-[#5B6B5F]">{(m.body_text ?? "").replace(/\s+/g, " ")}</span>
              </button>
            ))}
            {rows.length === 0 && <p className="text-[#5B6B5F]">{view === "in" ? "No emails yet." : "Nothing sent yet."}</p>}
          </div>
        </Card>
      )}
      {open && (
        <Drawer title={open.subject || "(no subject)"} onClose={() => setOpen(null)}>
          <KV rows={[["From", open.from_addr], ["To", open.to_addr], ["Date", when(open.created_at)]]} />
          <div className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-white p-4">{open.body_text}</div>
          <div className="mt-4 flex gap-2">
            {open.direction === "in" && <Btn tone="main" onClick={() => { setCompose({ to: addrOf(open.from_addr), subject: /^re:/i.test(open.subject) ? open.subject : `Re: ${open.subject}`, inReplyTo: open.message_id }); setOpen(null); }}>Reply</Btn>}
            <Btn tone="danger" onClick={() => del(open)}>Delete</Btn>
          </div>
        </Drawer>
      )}
      {compose && <Compose init={compose} onClose={() => setCompose(null)} onSent={() => { setCompose(null); toast("Sent."); reload(); }} />}
    </div>
  );
}

function Compose({ init, onClose, onSent }: { init: { to: string; subject: string; inReplyTo: string | null }; onClose: () => void; onSent: () => void }) {
  const [to, setTo] = useState(init.to);
  const [subject, setSubject] = useState(init.subject);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<{ filename: string; content: string; size: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const MAX = 3 * 1024 * 1024;
  const pick = async (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const f of Array.from(list)) {
      if (next.reduce((n, x) => n + x.size, 0) + f.size > MAX) { setErr("Attachments are too big. Keep them under 3 MB total."); break; }
      const buf = new Uint8Array(await f.arrayBuffer());
      let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      next.push({ filename: f.name, content: btoa(bin), size: f.size });
    }
    setFiles(next);
  };
  const send = async () => {
    setBusy(true); setErr("");
    const r = await adminApi("mailbox_send", { to, subject, text, in_reply_to: init.inReplyTo, attachments: files.map(({ filename, content }) => ({ filename, content })) });
    setBusy(false);
    if (r.ok) onSent(); else setErr(r.data.error ?? "Couldn't send.");
  };
  return (
    <Drawer title={init.inReplyTo ? "Reply" : "New email"} onClose={onClose}>
      <div className="grid gap-3">
        <label className="grid gap-1 text-sm font-semibold">To<input className={field} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label className="grid gap-1 text-sm font-semibold">Subject<input className={field} value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
        <label className="grid gap-1 text-sm font-semibold">Message<textarea className={field} rows={10} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <div className="grid gap-2">
          <label className="inline-flex w-fit cursor-pointer rounded-lg border border-[#D5DFD6] bg-white px-3 py-1.5 text-sm font-semibold">Attach files<input type="file" multiple className="hidden" onChange={(e) => { setErr(""); pick(e.target.files); e.target.value = ""; }} /></label>
          {files.map((f, i) => (
            <p key={i} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-sm"><span className="truncate">{f.filename} <span className="text-[#5B6B5F]">({Math.max(1, Math.round(f.size / 1024))} KB)</span></span><button type="button" className="font-semibold text-[#B4421A]" onClick={() => setFiles(files.filter((_, j) => j !== i))}>Remove</button></p>
          ))}
          <p className="text-xs text-[#5B6B5F]">Up to 3 MB total.</p>
        </div>
        {err && <p role="alert" className="text-red-700">{err}</p>}
        <div className="flex gap-2"><Btn tone="main" disabled={busy} onClick={send}>{busy ? "Sending..." : "Send"}</Btn><Btn onClick={onClose}>Cancel</Btn></div>
      </div>
    </Drawer>
  );
}

type RpRow = { id: string; reporter: string; reporter_email: string; reported: string; reported_email: string; reporter_id: string; reported_id: string; booking_id: string | null; conversation_id: string | null; booking?: { amount_cents: number | null; fee_cents: number | null; payment_status: string; payout_hold: boolean; status: string } | null; reason: string; details: string | null; status: string; admin_note: string | null; created_at: string };

export function Reports({ toast, refreshBadges }: Pick<Props, "toast"> & { refreshBadges: () => void }) {
  const { data, error, loading, reload } = useAdminData<{ rows: RpRow[] }>("reports");
  const [open, setOpen] = useState<RpRow | null>(null);
  const [note, setNote] = useState("");
  const update = async (status: "open" | "resolved") => {
    if (!open) return;
    const r = await adminApi("report_update", { id: open.id, status, note });
    toast(r.ok ? (status === "resolved" ? "Marked resolved." : "Reopened.") : r.data.error ?? "Failed");
    if (r.ok) { setOpen(null); reload(); refreshBadges(); }
  };
  const [refund, setRefund] = useState("");
  const decide = async (decision: "refund" | "partial" | "release") => {
    if (!open) return;
    const cents = Math.round(Number(refund) * 100);
    const msg = decision === "refund" ? "Refund the customer in full and cancel the booking?" : decision === "partial" ? `Refund $${(cents / 100).toFixed(2)} to the customer and pay the caregiver the rest?` : "Release the payout to the caregiver?";
    if (!window.confirm(msg)) return;
    const r = await adminApi("report_decide", { id: open.id, decision, cents, note });
    toast(r.ok ? String(r.data.result ?? "Done.") : r.data.error ?? "Failed");
    if (r.ok) { setOpen(null); setRefund(""); reload(); refreshBadges(); }
  };
  return (
    <div>
      <h1 className="font-display mb-4 text-4xl">Reports</h1>
      <Loading error={error} loading={loading && !data} />
      {data && (
        <Table<RpRow>
          rows={data.rows}
          onRow={(r) => { setOpen(r); setNote(r.admin_note ?? ""); }}
          searchText={(r) => `${r.reporter} ${r.reported} ${r.reason} ${r.details ?? ""}`}
          filters={[{ label: "Open", test: (r) => r.status === "open" }, { label: "Resolved", test: (r) => r.status === "resolved" }]}
          empty="No reports. That's good news."
          cols={[
            { key: "created_at", label: "When", render: (r) => when(r.created_at) },
            { key: "reported", label: "Reported", render: (r) => r.reported },
            { key: "reason", label: "Reason", render: (r) => r.reason },
            { key: "reporter", label: "By", render: (r) => r.reporter },
            { key: "status", label: "Status", render: (r) => <Chip tone={r.status === "open" ? "red" : "green"}>{r.status}</Chip> },
          ]}
        />
      )}
      {open && (
        <Drawer title={`Report: ${open.reason}`} onClose={() => setOpen(null)}>
          <KV rows={[["Reported", `${open.reported} ${open.reported_email}`], ["Reported by", `${open.reporter} ${open.reporter_email}`], ["When", when(open.created_at)], ["Booking", open.booking_id], ["Conversation", open.conversation_id], ["Status", open.status]]} />
          <div className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-white p-4">{open.details || "No details given."}</div>
          <label className="mt-4 grid gap-1 font-semibold">Your notes
            <textarea className={field} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          {open.booking && open.booking.payment_status === "paid" && (
            <div className="mt-4 grid gap-2 rounded-xl border border-[#E3E8D8] bg-white p-4">
              <p className="font-semibold">Booking money: ${((open.booking.amount_cents ?? 0) / 100).toFixed(2)} charged{open.booking.payout_hold ? " · payout on hold" : ""}</p>
              <label className="grid gap-1 text-sm font-semibold">Partial refund amount ($)
                <input className={field} inputMode="decimal" value={refund} onChange={(e) => setRefund(e.target.value)} placeholder="e.g. 20.00" />
              </label>
              <div className="flex flex-wrap gap-2">
                <Btn tone="line" onClick={() => decide("refund")}>Refund in full</Btn>
                <Btn tone="line" onClick={() => decide("partial")}>Partial refund, pay rest</Btn>
                <Btn tone="main" onClick={() => decide("release")}>Release payout</Btn>
              </div>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {open.status === "open" ? <Btn tone="main" onClick={() => update("resolved")}>Mark resolved</Btn> : <Btn tone="line" onClick={() => update("open")}>Reopen</Btn>}
          </div>
        </Drawer>
      )}
    </div>
  );
}
