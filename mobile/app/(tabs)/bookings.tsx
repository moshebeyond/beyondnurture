import PrivateOfferSheet from "../../components/PrivateOfferSheet";
import SentOffers from "../../components/SentOffers";
import { ReactNode, useCallback, useState } from "react";
import { Alert, Modal, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { supabase, SERVICES, Service } from "../../lib/supabase";
import { callApi } from "../../lib/api";
import { countNoun } from "../../lib/headcount";
import { C, money } from "../../lib/theme";
import { Button, Card, Chip, Empty, Err, Field } from "../../components/ui";

type Flt = "all" | "today" | "upcoming" | "action" | "past";
type Srt = "soon" | "late" | "amount";
const FLTS: [Flt, string][] = [["all", "All"], ["today", "Today"], ["upcoming", "Upcoming"], ["action", "Needs action"], ["past", "Past"]];
const SRTS: [Srt, string][] = [["soon", "Soonest"], ["late", "Latest"], ["amount", "Highest $"]];
const REVIEW_DAYS = 7;

type Status = "requested" | "confirmed" | "completed" | "cancelled" | "expired";
type B = {
  id: string; customer_id: string; provider_id: string; starts_at: string; hours: number; notes: string | null; cancel_hours: number | null; status: Status;
  amount_cents: number | null; payment_status: string | null; service: Service | null; tip_cents: number | null; options: { label: string }[] | null;
  series_index: number | null; series_total: number | null; hourly_rate: number | null; head_count: number | null; included_count: number | null; extra_rate: number | null;
  listing_id: string | null; payout_hold: boolean | null;
  provider: { display_name: string; hourly_rate: number } | null; customer: { full_name: string } | null;
};
type Offer = { id: string; starts_at: string; hours: number; hourly_rate: number; notes: string | null; provider: { display_name: string } | null };

const LABEL: Record<Status, string> = { requested: "Waiting for caregiver", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled", expired: "Expired (no charge)" };
const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const PROBLEMS = ["The caregiver didn't show up", "Left early or arrived very late", "Damage or theft", "I felt unsafe", "Not what we agreed", "Other"];
const REPORTS = ["Felt unsafe", "Harassment or inappropriate messages", "No-show or unreliable", "Asked to pay or book outside the app", "Fake profile or false information", "Other"];

function Sheet({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: "90%" }}>
          <Text style={{ fontSize: 20, fontWeight: "800", color: C.text }}>{title}</Text>
          {sub ? <Text style={{ color: C.muted, marginTop: 2, marginBottom: 6 }}>{sub}</Text> : null}
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
const Pick = ({ text, on, onPress }: { text: string; on: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} style={{ paddingVertical: 10, flexDirection: "row", alignItems: "center" }}>
    <Text style={{ color: C.green, fontSize: 18, width: 26 }}>{on ? "●" : "○"}</Text><Text style={{ color: C.text, flex: 1 }}>{text}</Text>
  </Pressable>
);
const Amounts = ({ values, tip, setTip }: { values: string[]; tip: string; setTip: (v: string) => void }) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 6 }}>
    {values.map((v) => (
      <Pressable key={v} onPress={() => setTip(v)} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderWidth: 1, borderColor: tip === v ? C.green : C.border, backgroundColor: tip === v ? C.greenSoft : "#fff", marginRight: 8, marginBottom: 8 }}>
        <Text style={{ color: tip === v ? C.green : C.text, fontWeight: "600" }}>{v === "0" ? "No tip" : `$${v}`}</Text>
      </Pressable>
    ))}
  </View>
);


// Compact buttons like the website's booking cards.
const Btn = ({ title, kind, onPress, busy, disabled }: { title: string; kind?: "line" | "danger"; onPress: () => void; busy?: boolean; disabled?: boolean }) => {
  const solid = !kind;
  const col = kind === "danger" ? "#B4421A" : C.green;
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} style={{ borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11, borderWidth: 1, borderColor: solid ? C.green : col, backgroundColor: solid ? C.green : "#fff", opacity: disabled || busy ? 0.5 : 1 }}>
      <Text style={{ color: solid ? "#fff" : col, fontWeight: "700", fontSize: 15 }}>{busy ? "…" : title}</Text>
    </Pressable>
  );
};
export default function Bookings() {
  const router = useRouter();
  const [uid, setUid] = useState("");
  const [rows, setRows] = useState<B[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [addrId, setAddrId] = useState("");
  const [reviewed, setReviewed] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState<null | { kind: "complete" | "tip" | "review" | "problem" | "report" | "hours"; b: B }>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [tip, setTip] = useState("0");
  const [reason, setReason] = useState("");
  const [extra, setExtra] = useState(1);
  const [working, setWorking] = useState(false);
  const [sheetErr, setSheetErr] = useState("");
  const [offerFor, setOfferFor] = useState<B | null>(null);
  const [flt, setFlt] = useState<Flt>("all");
  const [srt, setSrt] = useState<Srt>("soon");
  const [zips, setZips] = useState<Record<string, string>>({});
  const [roster, setRoster] = useState<{ id: string; name: string; active: boolean }[] | null>(null);
  const [pickFor, setPickFor] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: s } = await supabase.auth.getSession();
    const me = s.session?.user.id;
    if (!me) return;
    setUid(me);
    const { data } = await supabase
      .from("bookings")
      .select("id, customer_id, provider_id, starts_at, hours, notes, cancel_hours, status, amount_cents, payment_status, service, tip_cents, options, series_index, series_total, hourly_rate, head_count, included_count, extra_rate, listing_id, payout_hold, provider:provider_profiles!provider_id(display_name, hourly_rate), customer:profiles!customer_id(full_name)")
      .or(`customer_id.eq.${me},provider_id.eq.${me}`)
      .order("starts_at", { ascending: false });
    const list = (data ?? []) as unknown as B[];
    setRows(list);
    const asProv = list.some((b) => b.provider_id === me);
    if (asProv) { const ag = await callApi<{ agency?: { id: string } | null; caregivers?: { id: string; name: string; active: boolean }[] }>("/api/agency/me"); setRoster(ag.ok && ag.data.agency ? (ag.data.caregivers ?? []).filter((c) => c.active) : null); }
    const mineReq = list.filter((b) => b.provider_id === me && b.status !== "cancelled").map((b) => b.id).slice(0, 100);
    if (mineReq.length) { const z = await callApi<{ zips?: Record<string, string> }>("/api/bookings/zips", { ids: mineReq }); if (z.ok) setZips(z.data.zips ?? {}); }
    const { data: of } = await supabase.from("private_offers").select("id, starts_at, hours, hourly_rate, notes, provider:provider_profiles!provider_id(display_name)").eq("customer_id", me).eq("status", "offered").gt("starts_at", new Date().toISOString()).order("starts_at");
    setOffers((of ?? []) as unknown as Offer[]);
    const { data: ad } = await supabase.from("seeker_addresses").select("id, is_default").eq("user_id", me).order("created_at");
    setAddrId(((ad ?? []).find((a) => a.is_default) ?? (ad ?? [])[0])?.id ?? "");
    const { data: rv } = await supabase.from("reviews").select("booking_id").eq("customer_id", me);
    setReviewed(new Set((rv ?? []).map((r) => r.booking_id)));
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const open = (kind: NonNullable<typeof sheet>["kind"], b: B) => { setSheet({ kind, b }); setStars(0); setComment(""); setTip(kind === "tip" ? "5" : "0"); setReason(""); setExtra(1); setSheetErr(""); };
  const close = () => setSheet(null);

  async function act(id: string, action: "accept" | "cancel" | "complete", caregiverId?: string) {
    if (action === "accept" && roster && !caregiverId) { setPickFor(id); return; }
    setPickFor(null);
    setBusyId(id); setError("");
    const r = await callApi<{ code?: string }>(`/api/bookings/${id}/${action}`, caregiverId ? { caregiver_id: caregiverId } : undefined);
    setBusyId("");
    if (!r.ok && String(r.data.code ?? "").startsWith("bg_")) {
      Alert.alert("Background check needed", r.data.error ?? "You need a cleared background check to accept bookings.", [{ text: "Not now", style: "cancel" }, { text: "Go to my check", onPress: () => router.push("/(tabs)/work") }]);
    } else if (!r.ok) setError(r.data.error ?? "That didn't work. Please try again.");
    callApi("/api/notifications/flush");
    load();
  }
  async function decline(id: string) {
    setBusyId(id);
    await supabase.from("bookings").update({ status: "cancelled" }).eq("id", id);
    setBusyId(""); callApi("/api/notifications/flush"); load();
  }
  async function offerAction(id: string, action: "accept" | "decline") {
    setError("");
    if (action === "accept" && !addrId) return setError("Add an address in Account first, then accept the offer.");
    setBusyId(id);
    const r = await callApi("/api/offers", { action, id, address_id: addrId });
    setBusyId("");
    if (!r.ok) setError(r.data.error ?? "That didn't work.");
    load();
  }
  async function submitSheet() {
    if (!sheet) return;
    const { kind, b } = sheet;
    setSheetErr("");
    const cents = Math.round(Number(tip) * 100) || 0;
    if (kind === "complete" && stars < 1) return setSheetErr("Please choose a star rating to complete the job.");
    if (kind === "review" && stars < 1) return setSheetErr("Please choose a star rating.");
    if (kind === "problem" && !reason) return setSheetErr("Please choose what went wrong.");
    if (kind === "report" && !reason) return setSheetErr("Please choose a reason.");
    setWorking(true);
    let r: { ok: boolean; data: { error?: string; tipError?: string } } = { ok: true, data: {} };
    if (kind === "complete") r = await callApi(`/api/bookings/${b.id}/complete`, { rating: stars, comment: comment.trim(), tip_cents: cents });
    else if (kind === "tip") r = await callApi(`/api/bookings/${b.id}/tip`, { cents });
    else if (kind === "hours") r = await callApi(`/api/bookings/${b.id}/extend`, { hours: extra });
    else if (kind === "problem") r = await callApi(`/api/bookings/${b.id}/problem`, { reason, details: comment.trim() });
    else if (kind === "report") r = await callApi("/api/report", { reported_id: b.provider_id, booking_id: b.id, reason, details: comment.trim() });
    else {
      const { error: e } = await supabase.from("reviews").insert({ booking_id: b.id, provider_id: b.provider_id, customer_id: b.customer_id, rating: stars, comment: comment.trim() || null });
      if (e) r = { ok: false, data: { error: e.message.startsWith("review:") ? e.message.slice(7).trim() : "Your review didn't save. Please try again." } };
    }
    setWorking(false);
    if (!r.ok) return setSheetErr(r.data.error ?? "That didn't work. Please try again.");
    close();
    if (kind === "complete" && r.data.tipError) Alert.alert("Job complete", `Your rating was saved. ${r.data.tipError}`);
    if (kind === "hours") Alert.alert("Request sent", "The caregiver will confirm the extra hours and you are charged when they accept.");
    if (kind === "report") Alert.alert("Thank you", "We received your report and our team will look into it. If you are in danger, call 911.");
    if (kind === "problem") Alert.alert("Thank you", "Payment is paused while our team reviews this.");
    load();
  }
  function block(b: B) {
    const name = b.provider?.display_name ?? "this caregiver";
    Alert.alert(`Block ${name}?`, "You won't be able to message or book each other.", [{ text: "Not now", style: "cancel" }, { text: "Block", style: "destructive", onPress: async () => { await supabase.from("user_blocks").insert({ blocker_id: uid, blocked_id: b.provider_id }); Alert.alert("Blocked", `${name} is blocked.`); } }]);
  }
  const sure = (title: string, msg: string, go: () => void) => Alert.alert(title, msg, [{ text: "Not now", style: "cancel" }, { text: "Yes", style: "destructive", onPress: go }]);

  const stale = (b: B) => b.status === "requested" && Date.parse(b.starts_at) <= Date.now();
  const isPast = (b: B) => b.status === "completed" || b.status === "cancelled" || b.status === "expired" || stale(b);
  const isLive = (b: B) => b.status === "confirmed" && Date.parse(b.starts_at) <= Date.now() && Date.parse(b.starts_at) + b.hours * 3600_000 > Date.now();
  const needsAction = (b: B) => (b.provider_id === uid && b.status === "requested" && !stale(b)) || (b.provider_id !== uid && b.status === "confirmed" && Date.parse(b.starts_at) <= Date.now() && !isLive(b)) || (b.provider_id !== uid && b.status === "completed" && !reviewed.has(b.id) && Date.now() < Date.parse(b.starts_at) + b.hours * 3600_000 + REVIEW_DAYS * 86400_000);
  const sameDay = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
  const amt = (b: B) => b.amount_cents ?? Math.round(Number(b.hourly_rate ?? b.provider?.hourly_rate ?? 0) * b.hours * 100);
  const view = rows
    .filter((b) => flt === "all" ? true : flt === "today" ? sameDay(b.starts_at) && !isPast(b) : flt === "upcoming" ? !isPast(b) : flt === "action" ? needsAction(b) : isPast(b))
    .sort((a, b) => srt === "late" ? b.starts_at.localeCompare(a.starts_at) : srt === "amount" ? amt(b) - amt(a) : a.starts_at.localeCompare(b.starts_at));
  const live = rows.filter((b) => b.provider_id !== uid && isLive(b));
  const actionCount = rows.filter(needsAction).length;

  const card = (b: B) => {
    const mine = b.provider_id === uid; // I am the caregiver on this booking
    const start = Date.parse(b.starts_at);
    const started = start <= Date.now();
    const cancelOpen = start - Date.now() > (b.cancel_hours ?? 5) * 3600_000;
    const busy = busyId === b.id;
    const expired = stale(b);
    const status: Status = expired ? "expired" : b.status;
    const hc = b.head_count ?? 1;
    const rate = b.hourly_rate ?? b.provider?.hourly_rate ?? null;
    const total = b.amount_cents ? money(b.amount_cents) : rate != null ? `$${((Number(rate) + Math.max(0, hc - Number(b.included_count ?? 1)) * Number(b.extra_rate ?? 0)) * b.hours).toFixed(2)}` : null;
    const name = b.provider?.display_name ?? "your caregiver";
    return (
      <Card key={b.id}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={{ fontSize: 17, fontWeight: "700", color: C.text }}>{mine ? b.customer?.full_name ?? "Customer" : b.provider?.display_name ?? "Caregiver"}</Text>
            <Text style={{ color: C.muted }}>{b.service ? SERVICES[b.service] : "Care"} · {b.hours} hr{Number(b.hours) === 1 ? "" : "s"}{hc > 1 && b.service ? ` · ${hc} ${countNoun(b.service, hc)}` : ""}{total ? ` · ${total}` : ""}</Text>
            <Text style={{ color: C.text, marginTop: 2 }}>{when(b.starts_at)}</Text>
            {mine && zips[b.id] ? <Text style={{ color: C.green, fontWeight: "700", marginTop: 2 }}>Job site ZIP: {zips[b.id]}</Text> : null}
          </View>
          <Chip text={LABEL[status]} bg={status === "requested" ? C.amberBg : status === "confirmed" ? C.greenSoft : "#F1ECE6"} color={status === "requested" ? C.amberText : status === "confirmed" ? C.greenDark : C.muted} />
        </View>
        {b.options?.length ? <Text style={{ color: C.text, marginTop: 4 }}>{b.options.map((o) => o.label).join(", ")}</Text> : null}
        {b.series_total && b.series_total > 1 ? <Text style={{ color: C.green, fontWeight: "600", marginTop: 4 }}>Recurring: visit {b.series_index} of {b.series_total}</Text> : null}
        {b.notes ? <Text style={{ color: C.muted, marginTop: 4 }}>“{b.notes}”</Text> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 12 }}>
          {mine && status === "requested" ? (<>
            <Btn title="Accept" onPress={() => act(b.id, "accept")} busy={busy} />
            <Btn title="Decline" kind="line" onPress={() => sure("Decline this request?", "The customer will be told.", () => decline(b.id))} disabled={busy} />
          </>) : null}
          {mine && status !== "expired" && !(status === "requested" && started) ? <Btn title="Make a private offer" kind="line" onPress={() => setOfferFor(b)} /> : null}
          {mine && status === "confirmed" && cancelOpen ? <Btn title="Cancel booking" kind="danger" onPress={() => sure("Cancel this booking?", "The customer will be refunded in full, and the cancellation will show on your public profile.", () => act(b.id, "cancel"))} disabled={busy} /> : null}
          {mine && status === "confirmed" && !cancelOpen && !started ? <Text style={{ color: C.muted, width: "100%" }}>Cancellation closed: less than {b.cancel_hours ?? 5} hours to go. Message the customer if something came up.</Text> : null}

          {!mine && status === "requested" ? <Btn title="Cancel request" kind="line" onPress={() => sure("Cancel this request?", "You have not been charged.", () => decline(b.id))} disabled={busy} /> : null}
          {!mine && expired ? <Text style={{ color: C.muted, width: "100%" }}>The start time passed before the caregiver answered. This request has closed and you were not charged.</Text> : null}
          {!mine && status === "confirmed" ? (<>
            {started ? <Btn title="Mark job complete" onPress={() => open("complete", b)} /> : null}
            {cancelOpen ? <Btn title="Cancel booking" kind="line" onPress={() => sure("Cancel this booking?", "You will be refunded.", () => act(b.id, "cancel"))} disabled={busy} /> : !started ? <Text style={{ color: C.muted, width: "100%" }}>Cancellation closed: less than {b.cancel_hours ?? 5} hours to go.</Text> : null}
            {b.payment_status === "paid" && start + b.hours * 3600_000 > Date.now() ? <Btn title="Add hours" kind="line" onPress={() => open("hours", b)} /> : null}
          </>) : null}
          {!mine && status === "completed" && !b.tip_cents && b.payment_status !== "refunded" ? <Btn title="Add a tip" kind="line" onPress={() => open("tip", b)} /> : null}
          {!mine && status === "completed" && b.tip_cents ? <Text style={{ color: C.green, fontWeight: "600" }}>Tip sent: {money(b.tip_cents)}</Text> : null}
          {!mine && status === "completed" && !reviewed.has(b.id) ? (Date.now() < start + b.hours * 3600_000 + REVIEW_DAYS * 86400_000 ? <Btn title="Leave a review" onPress={() => open("review", b)} /> : <Text style={{ color: C.muted }}>Review window closed (7 days)</Text>) : null}
          {!mine && status === "completed" && reviewed.has(b.id) ? <Text style={{ color: C.green, fontWeight: "600" }}>Review sent. Thank you.</Text> : null}
          {!mine && (status === "completed" || status === "cancelled" || status === "expired" || expired) ? <Btn title="Book again" kind="line" onPress={() => router.push({ pathname: "/book/[id]", params: { id: b.provider_id, ...(b.listing_id ? { listing: b.listing_id } : {}) } })} /> : null}
          {!mine && b.payout_hold ? <Chip text="Problem reported: payment paused while we review" bg={C.amberBg} color={C.amberText} /> : null}
          {!mine && !b.payout_hold && (status === "completed" || (status === "confirmed" && started)) && b.payment_status === "paid" ? <Btn title="Report a problem" kind="line" onPress={() => open("problem", b)} /> : null}
          {!mine ? (
            <View style={{ flexDirection: "row", gap: 16 }}>
              <Pressable onPress={() => open("report", b)}><Text style={{ color: "#B4421A", fontWeight: "600", textDecorationLine: "underline" }}>Report</Text></Pressable>
              <Pressable onPress={() => block(b)}><Text style={{ color: C.muted, fontWeight: "600", textDecorationLine: "underline" }}>Block</Text></Pressable>
            </View>
          ) : null}
        </View>
      </Card>
    );
  };
  const H = ({ t }: { t: string }) => <Text style={{ fontSize: 13, fontWeight: "800", color: C.muted, letterSpacing: 1, textTransform: "uppercase", marginTop: 16, marginBottom: 8 }}>{t}</Text>;

  const kind = sheet?.kind;
  const name = sheet?.b.provider?.display_name ?? "your caregiver";
  return (
    <>
      <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.green} />}>
        <Err text={error} />
        {offers.length ? (<>
          <H t="Private offers for you" />
          {offers.map((o) => (
            <Card key={o.id} style={{ borderColor: C.green, borderWidth: 2 }}>
              <Text style={{ fontSize: 17, fontWeight: "700", color: C.text }}>{o.provider?.display_name ?? "Caregiver"} sent you an offer</Text>
              <Text style={{ color: C.muted, marginTop: 4 }}>{when(o.starts_at)} · {o.hours} hr · ${Number(o.hourly_rate)}/hr · total ${(Number(o.hourly_rate) * Number(o.hours)).toFixed(2)}</Text>
              {o.notes ? <Text style={{ color: C.text, marginTop: 4 }}>{o.notes}</Text> : null}
              <Text style={{ color: C.muted, marginVertical: 8 }}>When you accept, the booking is confirmed and your saved card is charged.</Text>
              <View style={{ gap: 8 }}>
                <Button title="Accept and pay" onPress={() => offerAction(o.id, "accept")} busy={busyId === o.id} />
                <Button title="Decline" kind="line" onPress={() => offerAction(o.id, "decline")} disabled={busyId === o.id} />
              </View>
            </Card>
          ))}
        </>) : null}
        {uid ? <SentOffers uid={uid} /> : null}
        {!loading && rows.length === 0 && offers.length === 0 ? <Empty text="No bookings yet. Find a caregiver and send your first request." /> : null}
        {live.map((b) => (
          <View key={`live-${b.id}`} style={{ marginTop: 12, borderRadius: 20, backgroundColor: "#107C65", padding: 16 }}>
            <Text style={{ color: "#CFF3E3", fontWeight: "800", letterSpacing: 1, fontSize: 12 }}>● IN PROGRESS NOW</Text>
            <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800", marginTop: 4 }}>{b.provider?.display_name ?? "Your caregiver"}</Text>
            <Text style={{ color: "#E3F6EC", marginTop: 2 }}>{b.service ? SERVICES[b.service] : "Care"} · ends about {new Date(Date.parse(b.starts_at) + b.hours * 3600_000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              {b.payment_status === "paid" ? <Pressable onPress={() => open("hours", b)} style={{ flex: 1, borderRadius: 999, backgroundColor: "#fff", paddingVertical: 12, alignItems: "center" }}><Text style={{ color: "#107C65", fontWeight: "800" }}>+ Add hours</Text></Pressable> : null}
              <Pressable onPress={() => open("complete", b)} style={{ flex: 1, borderRadius: 999, borderWidth: 1.5, borderColor: "#fff", paddingVertical: 12, alignItems: "center" }}><Text style={{ color: "#fff", fontWeight: "800" }}>Mark complete</Text></Pressable>
            </View>
          </View>
        ))}
        {rows.length ? (
          <View style={{ marginTop: 14 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {FLTS.map(([k, label]) => (
                <Pressable key={k} onPress={() => setFlt(k)} style={{ borderRadius: 999, borderWidth: 1, borderColor: flt === k ? C.green : C.border, backgroundColor: flt === k ? C.green : "#fff", paddingHorizontal: 16, paddingVertical: 9, marginRight: 8 }}>
                  <Text style={{ color: flt === k ? "#fff" : C.text, fontWeight: "700" }}>{label}{k === "action" && actionCount > 0 ? ` (${actionCount})` : ""}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={{ flexDirection: "row", alignItems: "center", marginTop: 10 }}>
              <Text style={{ color: C.muted, marginRight: 8 }}>Sort:</Text>
              {SRTS.map(([k, label]) => (
                <Pressable key={k} onPress={() => setSrt(k)} style={{ marginRight: 14 }}><Text style={{ color: srt === k ? C.green : C.muted, fontWeight: srt === k ? "800" : "600", textDecorationLine: srt === k ? "underline" : "none" }}>{label}</Text></Pressable>
              ))}
            </View>
          </View>
        ) : null}
        {rows.length && view.length === 0 ? <Text style={{ color: C.muted, marginTop: 16 }}>Nothing here for this filter.</Text> : null}
        {view.map(card)}
      </ScrollView>

      {pickFor ? (
        <Sheet title="Who is going?" sub="Choose the caregiver from your team who will take this job." onClose={() => setPickFor(null)}>
          {(roster ?? []).length === 0 ? <Text style={{ color: C.muted, marginVertical: 10 }}>Add a caregiver to your team on the website first (Agency page).</Text> : null}
          {(roster ?? []).map((c) => <Pick key={c.id} text={c.name} on={false} onPress={() => act(pickFor, "accept", c.id)} />)}
          <View style={{ marginTop: 10 }}><Button title="Cancel" kind="line" onPress={() => setPickFor(null)} /></View>
        </Sheet>
      ) : null}
      {offerFor ? <PrivateOfferSheet uid={uid} customerId={offerFor.customer_id} customerName={offerFor.customer?.full_name ?? "customer"} onClose={() => setOfferFor(null)} /> : null}
      {sheet ? (
        <Sheet
          onClose={close}
          title={kind === "complete" ? "Complete the job" : kind === "tip" ? "Add a tip" : kind === "review" ? "Leave a review" : kind === "problem" ? "Report a problem" : kind === "report" ? `Report ${name}` : "Add hours"}
          sub={kind === "complete" ? `Please rate ${name} to finish. Your caregiver is paid once you complete.` : kind === "tip" ? `Say thanks to ${name}. They receive it minus card processing.` : kind === "problem" ? "Payment is paused while our team looks into it." : kind === "report" ? "Only our team sees this. They are not told who reported them." : kind === "hours" ? "The caregiver confirms the extra hours and you are charged when they accept." : undefined}
        >
          {kind === "complete" || kind === "review" ? (
            <View style={{ flexDirection: "row", marginVertical: 10 }}>
              {[1, 2, 3, 4, 5].map((n) => <Pressable key={n} onPress={() => setStars(n)} accessibilityLabel={`${n} star${n > 1 ? "s" : ""}`}><Text style={{ fontSize: 40, color: n <= stars ? "#E0A21A" : C.border, marginRight: 4 }}>★</Text></Pressable>)}
            </View>
          ) : null}
          {kind === "problem" ? PROBLEMS.map((x) => <Pick key={x} text={x} on={reason === x} onPress={() => setReason(x)} />) : null}
          {kind === "report" ? REPORTS.map((x) => <Pick key={x} text={x} on={reason === x} onPress={() => setReason(x)} />) : null}
          {kind === "hours" ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginVertical: 10 }}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <Pressable key={n} onPress={() => setExtra(n)} style={{ width: 52, height: 44, borderRadius: 12, borderWidth: 1, borderColor: extra === n ? C.green : C.border, backgroundColor: extra === n ? C.green : "#fff", alignItems: "center", justifyContent: "center", marginRight: 8, marginBottom: 8 }}>
                  <Text style={{ color: extra === n ? "#fff" : C.text, fontWeight: "700" }}>+{n} hr</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {kind === "complete" || kind === "review" || kind === "problem" || kind === "report" ? (
            <Field label={kind === "problem" || kind === "report" ? "Details (optional)" : "Write a few words (optional)"} value={comment} onChangeText={setComment} multiline maxLength={kind === "report" ? 2000 : 1000} style={{ minHeight: 80, textAlignVertical: "top" }} />
          ) : null}
          {kind === "complete" ? (<><Text style={{ fontWeight: "700", color: C.text, marginTop: 4 }}>Add a tip (optional)</Text><Amounts values={["0", "5", "10", "20"]} tip={tip} setTip={setTip} /></>) : null}
          {kind === "tip" ? <Amounts values={["5", "10", "20", "50"]} tip={tip} setTip={setTip} /> : null}
          {kind === "complete" || kind === "tip" ? <Text style={{ color: C.muted, fontSize: 12, marginTop: 4 }}>Tips are charged to the card you booked with, are at least $3, and are not refundable by Nurtche.</Text> : null}
          <View style={{ marginTop: 10 }}><Err text={sheetErr} /></View>
          <Button title={kind === "complete" ? "Complete job" : kind === "tip" ? "Send tip" : kind === "review" ? "Send review" : kind === "hours" ? "Send request" : "Send report"} onPress={submitSheet} busy={working} />
          <View style={{ marginTop: 8, marginBottom: 6 }}><Button title="Cancel" kind="line" onPress={close} /></View>
        </Sheet>
      ) : null}
    </>
  );
}
