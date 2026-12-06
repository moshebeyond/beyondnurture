"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import QRCode from "qrcode";
import SiteNav from "../../SiteNav";
import { supabase } from "@/lib/supabase";
import { loginHref } from "@/lib/redirect";

const SITE = "https://beyondnurture.com";

type StickerOrder = { id: string; quantity: number; status: string; created_at: string; city: string };
type Commission = { id: string; amount_cents: number; status: string; created_at: string };

const money = (c: number) => `$${(c / 100).toFixed(2)}`;

export default function Affiliate() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [qr, setQr] = useState("");
  const [referred, setReferred] = useState(0);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [orders, setOrders] = useState<StickerOrder[]>([]);
  const [uid, setUid] = useState("");
  const [ship, setShip] = useState({ name: "", street: "", city: "", state: "", zip: "", qty: "1" });
  const [ordering, setOrdering] = useState(false);
  const [omsg, setOmsg] = useState("");

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) return router.replace(loginHref());
      const { data: aff } = await supabase.from("affiliates").select("code").eq("provider_id", user.id).maybeSingle();
      if (!aff) return router.replace("/dashboard");
      setCode(aff.code);
      setUid(user.id);
      const { data: pr } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
      const { data: up } = await supabase.from("user_private").select("street, city, state, zip").eq("id", user.id).maybeSingle();
      setShip((x) => ({ ...x, name: pr?.full_name ?? "", street: up?.street ?? "", city: up?.city ?? "", state: up?.state ?? "", zip: String(up?.zip ?? "").slice(0, 5) }));
      const { data: od } = await supabase.from("sticker_orders").select("id, quantity, status, created_at, city").order("created_at", { ascending: false }).limit(10);
      setOrders((od ?? []) as StickerOrder[]);
      setQr(await QRCode.toDataURL(`${SITE}/r/${aff.code}`, { width: 700, margin: 1, errorCorrectionLevel: "M", color: { dark: "#26332B", light: "#FFFFFF" } }));
      const { count } = await supabase.from("referrals").select("id", { count: "exact", head: true });
      setReferred(count ?? 0);
      const { data: cm } = await supabase
        .from("affiliate_commissions")
        .select("id, amount_cents, status, created_at")
        .order("created_at", { ascending: false })
        .limit(50);
      setCommissions((cm ?? []) as Commission[]);
      setLoading(false);
    })();
  }, [router]);

  const link = `${SITE}/r/${code}`;
  const pending = commissions.filter((c) => c.status === "pending" || c.status === "approved").reduce((a, c) => a + c.amount_cents, 0);
  const paid = commissions.filter((c) => c.status === "paid").reduce((a, c) => a + c.amount_cents, 0);

  async function orderSticker() {
    setOmsg("");
    const q = Number(ship.qty);
    if (!ship.name.trim() || !ship.street.trim() || !ship.city.trim() || ship.state.trim().length < 2 || !/^\d{5}$/.test(ship.zip)) return setOmsg("Please fill in your name and full mailing address.");
    setOrdering(true);
    const { error } = await supabase.from("sticker_orders").insert({ user_id: uid, quantity: q, ship_name: ship.name.trim(), street: ship.street.trim(), city: ship.city.trim(), state: ship.state.trim(), zip: ship.zip });
    setOrdering(false);
    if (error) return setOmsg("We couldn't place the order. Please try again.");
    setOmsg("Order received! We'll mail your sticker to the address above.");
    const { data: od } = await supabase.from("sticker_orders").select("id, quantity, status, created_at, city").order("created_at", { ascending: false }).limit(10);
    setOrders((od ?? []) as StickerOrder[]);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <style>{`@media print { body * { visibility: hidden } .sticker, .sticker * { visibility: visible } .sticker { position: fixed; left: 0; top: 0; width: 11.5in; height: 3in; border-radius: 0 !important; } @page { size: 11.5in 3in; margin: 0 } }`}</style>
      <div className="print:hidden"><SiteNav /></div>
      <section className="mx-auto max-w-3xl px-6 py-10">
        <Link href="/dashboard?view=caregiver&tab=settings" className="text-sm font-semibold text-[#107C65] underline print:hidden">Back to settings</Link>
        <h1 className="mt-2 text-4xl font-extrabold print:hidden">Referrals and your sticker</h1>
        {loading ? (
          <p className="mt-6 text-[#5B6B5F]">Loading...</p>
        ) : (
          <>
            <p className="mt-3 text-[#5B6B5F] print:hidden">
              Put your sticker on your car. When someone scans it and signs up as a customer, they are linked to you. You earn
              commission when their bookings are completed: currently 20% of Beyond Nurture&apos;s fee, on every booking they
              complete, for as long as they use Beyond Nurture. Payouts start once payments go live.
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-3 print:hidden">
              <div className="rounded-2xl border border-[#D9DFCB] bg-white p-4"><p className="text-sm text-[#5B6B5F]">Customers referred</p><p className="text-3xl font-extrabold">{referred}</p></div>
              <div className="rounded-2xl border border-[#D9DFCB] bg-white p-4"><p className="text-sm text-[#5B6B5F]">Earned, not yet paid</p><p className="text-3xl font-extrabold">{money(pending)}</p></div>
              <div className="rounded-2xl border border-[#D9DFCB] bg-white p-4"><p className="text-sm text-[#5B6B5F]">Paid out</p><p className="text-3xl font-extrabold">{money(paid)}</p></div>
            </div>

            <h2 className="mt-8 text-2xl font-extrabold print:hidden">Your bumper sticker</h2>
            <div className="sticker mt-3 flex aspect-[11.5/3] w-full items-center gap-[3%] overflow-hidden rounded-2xl bg-[#107C65] p-[2.5%] text-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {qr && <img src={qr} alt="QR code to join Beyond Nurture" className="h-full rounded-xl bg-white p-[1%]" />}
              <div className="min-w-0 flex-1">
                <p className="text-[clamp(14px,3.4vw,44px)] font-semibold leading-tight" style={{ fontFamily: "var(--font-display), serif" }}>Need trusted care nearby?</p>
                <p className="mt-[1%] text-[clamp(11px,2vw,26px)] text-[#FF9B6B]">Scan to book a verified neighbour in under 2 minutes.</p>
                <p className="mt-[1.5%] text-[clamp(10px,1.7vw,22px)]">beyondnurture.com</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 print:hidden">
              <button onClick={() => window.print()} className="rounded-full bg-[#107C65] px-5 py-2 font-semibold text-white">Print sticker</button>
              {qr && <a href={qr} download={`beyond-nurture-qr-${code}.png`} className="rounded-full border border-[#107C65] px-5 py-2 font-semibold text-[#107C65]">Download QR code</a>}
            </div>
            <p className="mt-2 text-sm text-[#5B6B5F] print:hidden">Printing gives an 11.5 x 3 inch bumper-sticker layout. Send the file to a sticker printer for weatherproof vinyl.</p>

            <div className="mt-6 rounded-2xl border border-[#D9DFCB] bg-white p-5 print:hidden">
              <h2 className="text-xl font-bold">Order a printed sticker</h2>
              <p className="mt-1 text-sm text-[#5B6B5F]">Tell us where to send it and we&apos;ll mail you a weatherproof bumper sticker with your QR code.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <input className="rounded-xl border border-[#D9DFCB] px-3 py-2.5" placeholder="Full name" value={ship.name} onChange={(e) => setShip({ ...ship, name: e.target.value })} />
                <input className="rounded-xl border border-[#D9DFCB] px-3 py-2.5" placeholder="Street address" value={ship.street} onChange={(e) => setShip({ ...ship, street: e.target.value })} />
                <input className="rounded-xl border border-[#D9DFCB] px-3 py-2.5" placeholder="City" value={ship.city} onChange={(e) => setShip({ ...ship, city: e.target.value })} />
                <div className="grid grid-cols-2 gap-2">
                  <input className="rounded-xl border border-[#D9DFCB] px-3 py-2.5" placeholder="State" value={ship.state} onChange={(e) => setShip({ ...ship, state: e.target.value })} />
                  <input className="rounded-xl border border-[#D9DFCB] px-3 py-2.5" placeholder="ZIP" inputMode="numeric" maxLength={5} value={ship.zip} onChange={(e) => setShip({ ...ship, zip: e.target.value.replace(/\D/g, "") })} />
                </div>
              </div>
              <label className="mt-2 flex items-center gap-2 text-sm font-semibold">How many?
                <select className="rounded-lg border border-[#D9DFCB] px-2 py-1.5 font-normal" value={ship.qty} onChange={(e) => setShip({ ...ship, qty: e.target.value })}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <button type="button" disabled={ordering} onClick={orderSticker} className="mt-3 rounded-full bg-[#E0662F] px-5 py-2.5 font-semibold text-white disabled:opacity-60">{ordering ? "Placing order..." : "Order sticker"}</button>
              {omsg && <p role="status" className="mt-2 text-sm font-semibold text-[#107C65]">{omsg}</p>}
              {orders.length > 0 && (
                <ul className="mt-3 grid gap-1 text-sm text-[#5B6B5F]">
                  {orders.map((o) => <li key={o.id}>{new Date(o.created_at).toLocaleDateString([], { dateStyle: "medium" })}: {o.quantity} sticker{o.quantity === 1 ? "" : "s"} to {o.city} · <b className="capitalize">{o.status}</b></li>)}
                </ul>
              )}
            </div>

            <div className="mt-6 rounded-2xl border border-[#D9DFCB] bg-white p-4 print:hidden">
              <p className="text-sm font-semibold">Your referral link</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <code className="break-all rounded bg-[#FBF8F2] px-2 py-1">{link}</code>
                <button onClick={copy} className="rounded-full border border-[#D9DFCB] px-4 py-1 text-sm font-semibold">{copied ? "Copied" : "Copy"}</button>
              </div>
              <p className="mt-2 text-sm text-[#5B6B5F]">Your code: <b>{code}</b></p>
            </div>

            <h2 className="mt-8 text-2xl font-extrabold print:hidden">Commission history</h2>
            <div className="mt-3 grid gap-2 print:hidden">
              {commissions.length === 0 && <p className="rounded-2xl border border-dashed border-[#D9DFCB] p-5 text-[#5B6B5F]">No commission yet. It appears here when a customer you referred completes a booking.</p>}
              {commissions.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#D9DFCB] bg-white px-4 py-3">
                  <span>{new Date(c.created_at).toLocaleDateString([], { dateStyle: "medium" })}</span>
                  <span className="font-semibold">{money(c.amount_cents)}</span>
                  <span className="rounded-full bg-[#FBF8F2] px-3 py-1 text-sm font-semibold capitalize">{c.status}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
