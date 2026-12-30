import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useStripe } from "@stripe/stripe-react-native";
import { supabase, SERVICES, Service } from "../../lib/supabase";
import { callApi } from "../../lib/api";
import { C } from "../../lib/theme";
import { Button, Card, Err, Field } from "../../components/ui";
import { countLabel, countNoun, hasCount, ratePerHour, usdRate } from "../../lib/headcount";
import { Avail, Day, DAYS, MONTHS, lenText, makeScheduler, nextDays, nyToMs, t12 } from "../../lib/schedule";

type Listing = { id: string; service: Service; hourly_rate: number; min_hours: number; max_count: number | null; extra_rate: number | null; included_count: number | null; min_notice_hours: number | null };
type Opt = { id: string; listing_id: string; category: string; label: string; extra_hourly: number };
type Addr = { id: string; label: string | null; street: string; city: string; state: string; zip: string; is_default: boolean };
type CardRow = { id: string; brand: string; last4: string; exp_month: number; exp_year: number; isDefault: boolean };

const Chipbtn = ({ text, on, off, onPress }: { text: string; on?: boolean; off?: boolean; onPress: () => void }) => (
  <Pressable disabled={off} onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: on ? C.green : C.border, backgroundColor: on ? C.green : "#fff", opacity: off ? 0.35 : 1, marginRight: 8, marginBottom: 8 }}>
    <Text style={{ color: on ? "#fff" : C.text, fontWeight: "600" }}>{text}</Text>
  </Pressable>
);

// One swipeable row of time buttons with arrow buttons at both ends.
function TimeGrid({ children }: { count?: number; children: React.ReactNode }) {
  const ref = useRef<any>(null);
  const x = useRef(0);
  const [pos, setPos] = useState({ x: 0, w: 0, c: 0 });
  const go = (d: number) => ref.current?.scrollTo({ x: Math.max(0, x.current + d), animated: true });
  const canL = pos.x > 4, canR = pos.x + pos.w < pos.c - 4;
  const Arrow = ({ side, on }: { side: "left" | "right"; on: boolean }) => (
    <Pressable onPress={() => go(side === "left" ? -220 : 220)} style={{ position: "absolute", top: 0, bottom: 8, [side]: 0, width: 38, alignItems: "center", justifyContent: "center", opacity: on ? 1 : 0 }} pointerEvents={on ? "auto" : "none"}>
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: C.green, alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 4, elevation: 4 }}>
        <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800", marginTop: -2 }}>{side === "left" ? "‹" : "›"}</Text>
      </View>
    </Pressable>
  );
  return (
    <View>
      <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} scrollEventThrottle={32}
        onScroll={(e) => { x.current = e.nativeEvent.contentOffset.x; setPos({ x: x.current, w: e.nativeEvent.layoutMeasurement.width, c: e.nativeEvent.contentSize.width }); }}
        onContentSizeChange={(w) => setPos((p) => ({ ...p, c: w }))} onLayout={(e) => setPos((p) => ({ ...p, w: e.nativeEvent.layout.width }))}>
        {children}
      </ScrollView>
      <Arrow side="left" on={canL} />
      <Arrow side="right" on={canR} />
    </View>
  );
}

function AddrSelect({ addrs, value, onChange }: { addrs: Addr[]; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const cur = addrs.find((a) => a.id === value);
  const opts = [...addrs.map((a) => ({ v: a.id, t: `${a.street}, ${a.city}, ${a.state} ${a.zip}` })), { v: "__new", t: "+ Add a new address" }];
  return (
    <View>
      <Pressable onPress={() => setOpen(true)} style={{ borderWidth: 1, borderColor: C.border, borderRadius: 12, backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: cur || value === "__new" ? C.text : C.muted, fontSize: 16, flex: 1 }} numberOfLines={1}>{value === "__new" ? "New address" : cur ? `${cur.street}, ${cur.city}, ${cur.state} ${cur.zip}` : "Choose an address"}</Text>
        <Text style={{ color: C.muted, marginLeft: 8 }}>▾</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }} onPress={() => setOpen(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, width: "100%", maxWidth: 560, alignSelf: "center" }}>
            <Text style={{ fontSize: 20, fontWeight: "800", color: C.text, marginBottom: 8 }}>Where do you need care?</Text>
            {opts.map((o) => (
              <Pressable key={o.v} onPress={() => { onChange(o.v); setOpen(false); }} style={{ paddingVertical: 14, flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderColor: "#EEF0E6" }}>
                <Text style={{ color: C.green, fontSize: 18, width: 28 }}>{o.v === "__new" ? "" : o.v === value ? "●" : "○"}</Text>
                <Text style={{ color: o.v === "__new" ? C.green : C.text, fontSize: 16, fontWeight: o.v === "__new" ? "700" : "400", flex: 1 }}>{o.t}</Text>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
const ASK: Record<string, string> = { pet_type: "What kind of pet?", pet_service: "What do you need?", care_type: "What kind of care?", age_group: "Age" };

const CheckRow = ({ text, right, on, onPress }: { text: string; right?: string; on: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: on ? C.green : C.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 14, marginBottom: 10, backgroundColor: "#fff" }}>
    <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: on ? C.green : "#8A978D", backgroundColor: on ? C.green : "#fff", alignItems: "center", justifyContent: "center", marginRight: 12 }}>{on ? <Text style={{ color: "#fff", fontWeight: "800", fontSize: 14 }}>✓</Text> : null}</View>
    <Text style={{ flex: 1, color: C.text, fontSize: 17, fontWeight: "600" }}>{text}</Text>
    {right ? <Text style={{ color: C.muted, fontSize: 15 }}>{right}</Text> : null}
  </Pressable>
);
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function MonthCal({ days, day, ok, onPick }: { days: Day[]; day: Day | null; ok: (d: Day) => boolean; onPick: (d: Day) => void }) {
  const first = days[0];
  const [view, setView] = useState({ y: first.y, m: first.m });
  const lead = new Date(Date.UTC(view.y, view.m - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(view.y, view.m, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  const step = (n: number) => setView((v) => { const t = new Date(Date.UTC(v.y, v.m - 1 + n, 1)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 }; });
  const atStart = view.y === first.y && view.m === first.m;
  return (
    <View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <Pressable disabled={atStart} onPress={() => step(-1)} style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center", opacity: atStart ? 0.4 : 1 }}><Text style={{ fontSize: 20, color: C.text }}>‹</Text></Pressable>
        <Text style={{ fontWeight: "800", fontSize: 18, color: C.text }}>{MN[view.m - 1]} {view.y}</Text>
        <Pressable onPress={() => step(1)} style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 20, color: C.text }}>›</Text></Pressable>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {WD.map((w) => <Text key={w} style={{ width: "14.2857%", textAlign: "center", color: C.muted, fontSize: 13, paddingVertical: 4 }}>{w}</Text>)}
        {cells.map((d, i) => {
          if (d == null) return <View key={`b${i}`} style={{ width: "14.2857%", height: 46 }} />;
          const cand = days.find((x) => x.y === view.y && x.m === view.m && x.d === d);
          const can = !!cand && ok(cand);
          const sel = !!day && day.y === view.y && day.m === view.m && day.d === d;
          return (
            <View key={d} style={{ width: "14.2857%", height: 46, padding: 2 }}>
              <Pressable disabled={!can} onPress={() => cand && onPick(cand)} style={{ flex: 1, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: sel ? C.green : can ? "#fff" : "#EFEBE0", borderWidth: can ? 1.5 : 0, borderColor: C.green }}>
                <Text style={{ fontWeight: "700", fontSize: 16, color: sel ? "#fff" : can ? C.green : "#A9B0A4" }}>{d}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}
const H = ({ t }: { t: string }) => <Text style={{ fontSize: 17, fontWeight: "700", color: C.text, marginTop: 18, marginBottom: 8 }}>{t}</Text>;

export default function Book() {
  const { id, listing: listingParam } = useLocalSearchParams<{ id: string; listing?: string }>();
  const router = useRouter();
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const [uid, setUid] = useState("");
  const [name, setName] = useState("");
  const [cancelHours, setCancelHours] = useState(5);
  const [listings, setListings] = useState<Listing[]>([]);
  const [listingId, setListingId] = useState<string | null>(null);
  const [allAvail, setAllAvail] = useState<(Avail & { listing_id: string | null })[]>([]);
  const [busyTimes, setBusyTimes] = useState<[number, number][]>([]);
  const [day, setDay] = useState<Day | null>(null);
  const [startMin, setStartMin] = useState<number | null>(null);
  const [endMin, setEndMin] = useState<number | null>(null);
  const [count, setCount] = useState(1);
  const [notes, setNotes] = useState("");
  const [addrs, setAddrs] = useState<Addr[]>([]);
  const [addrId, setAddrId] = useState("");
  const [newAddr, setNewAddr] = useState<{ street: string; city: string; state: string; zip: string } | null>(null);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [cardId, setCardId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cardBusy, setCardBusy] = useState(false);
  const [error, setError] = useState("");
  const [opts, setOpts] = useState<Opt[]>([]);
  const [optSel, setOptSel] = useState<string[]>([]);
  const [recurring, setRecurring] = useState(false);
  const [recDays, setRecDays] = useState(7);
  const [recCount, setRecCount] = useState(4);

  const loadAddrs = useCallback(async (me: string) => {
    const { data } = await supabase.from("seeker_addresses").select("id, label, street, city, state, zip, is_default").eq("user_id", me).order("created_at");
    const list = (data ?? []) as Addr[];
    setAddrs(list);
    setAddrId((cur) => cur || list.find((a) => a.is_default)?.id || list[0]?.id || "");
  }, []);
  const loadCards = useCallback(async () => {
    const r = await callApi<{ cards: CardRow[] }>("/api/stripe/cards");
    const list = r.data.cards ?? [];
    setCards(list);
    setCardId((cur) => (cur && list.some((c) => c.id === cur) ? cur : list.find((c) => c.isDefault)?.id || list[0]?.id || ""));
    return list;
  }, []);

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const me = s.session?.user.id;
      if (!me) return;
      setUid(me);
      const { data: p } = await supabase.from("provider_profiles").select("display_name, cancel_hours").eq("id", id).eq("status", "approved").maybeSingle();
      setName(p?.display_name ?? "");
      setCancelHours(p?.cancel_hours ?? 5);
      const { data: ls } = await supabase.from("provider_listings").select("id, service, hourly_rate, min_hours, max_count, extra_rate, included_count, min_notice_hours").eq("provider_id", id).order("hourly_rate");
      const lst = (ls ?? []) as Listing[];
      setListings(lst);
      setListingId(lst.find((l) => l.id === listingParam)?.id ?? lst[0]?.id ?? null);
      const { data: av } = await supabase.from("provider_availability").select("weekday, start_time, end_time, listing_id").eq("provider_id", id);
      setAllAvail((av ?? []) as (Avail & { listing_id: string | null })[]);
      await Promise.all([loadAddrs(me), loadCards()]);
      setLoading(false);
    })();
  }, [id, listingParam, loadAddrs, loadCards]);

  const chosen = listings.find((l) => l.id === listingId) ?? null;
  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data } = await supabase.rpc("provider_busy", { p_provider: id, p_from: new Date().toISOString(), p_to: new Date(Date.now() + 100 * 86400000).toISOString(), p_listing: listingId });
      setBusyTimes(((data ?? []) as { starts_at: string; ends_at: string }[]).map((r) => [Date.parse(r.starts_at), Date.parse(r.ends_at)]));
    })();
    setDay(null); setStartMin(null); setEndMin(null);
    setOptSel([]);
    if (listingId) supabase.from("listing_options").select("id, listing_id, category, label, extra_hourly").eq("listing_id", listingId).order("created_at").then(({ data }) => setOpts(((data ?? []) as Opt[]).map((o) => ({ ...o, extra_hourly: Number(o.extra_hourly) }))));
    else setOpts([]);
  }, [id, listingId]);

  const sched = useMemo(() => {
    const own = allAvail.filter((a) => a.listing_id === listingId);
    const avail = own.length ? own : allAvail.filter((a) => !a.listing_id);
    return makeScheduler(avail, busyTimes, Number(chosen?.min_hours ?? 1), Number(chosen?.min_notice_hours ?? 1));
  }, [allAvail, busyTimes, listingId, chosen]);
  const days = useMemo(() => nextDays(30), []);
  const hasSlot = (d: Day) => sched.startAll(d).some((x) => x.ok);
  const startList = day ? sched.startAll(day) : [];
  const endList = day && startMin !== null ? sched.endAll(day, startMin) : [];
  const hours = startMin !== null && endMin !== null ? (endMin - startMin) / 60 : 0;

  const useCount = !!chosen && hasCount(chosen.service);
  const maxCount = useCount ? chosen!.max_count ?? (Number(chosen!.extra_rate) > 0 ? 10 : Math.max(1, Number(chosen!.included_count) || 1)) : 1;
  const n = useCount ? Math.min(Math.max(1, count), maxCount) : 1;
  const optExtra = opts.filter((o) => optSel.includes(o.id)).reduce((a, o) => a + o.extra_hourly, 0);
  const eff = chosen ? ratePerHour(chosen.hourly_rate, useCount ? Number(chosen.extra_rate ?? 0) : 0, n, chosen.included_count ?? 1) + optExtra : 0;
  const total = hours > 0 ? eff * hours : 0;
  const visits = recurring ? recCount : 1;

  const [review, setReview] = useState<{ start: Date; card: string; rows: string[][]; total: string } | null>(null);

  async function saveAddress() {
    if (!newAddr) return;
    const a = { street: newAddr.street.trim(), city: newAddr.city.trim(), state: newAddr.state.trim().toUpperCase(), zip: newAddr.zip.trim() };
    if (!a.street || !a.city || a.state.length !== 2 || !/^\d{5}$/.test(a.zip)) return setError("Please fill in street, city, 2-letter state and a 5-digit ZIP.");
    setError("");
    const first = addrs.length === 0;
    const { data, error: err } = await supabase.from("seeker_addresses").insert({ ...a, label: "Home", user_id: uid, is_default: first }).select("id").single();
    if (err || !data) return setError("We couldn't save that address.");
    if (first) await supabase.from("user_private").upsert({ id: uid, ...a }, { onConflict: "id" });
    setNewAddr(null); setAddrId(data.id); loadAddrs(uid);
  }

  // Card entry uses Stripe's own secure sheet: card numbers never touch our servers.
  async function addCard(): Promise<string> {
    setError(""); setCardBusy(true);
    const before = new Set(cards.map((c) => c.id));
    const r = await callApi<{ client_secret?: string }>("/api/stripe/setup-intent");
    if (!r.ok || !r.data.client_secret) { setCardBusy(false); setError(r.data.error ?? "Could not open the secure checkout page."); return ""; }
    const init = await initPaymentSheet({ merchantDisplayName: "Nurtche", setupIntentClientSecret: r.data.client_secret, returnURL: "nurtche://stripe-redirect" });
    if (init.error) { setCardBusy(false); setError(init.error.message); return ""; }
    const res = await presentPaymentSheet();
    if (res.error) { setCardBusy(false); if (res.error.code !== "Canceled") setError(res.error.message); return ""; }
    await new Promise((r2) => setTimeout(r2, 800));
    const list = await loadCards();
    setCardBusy(false);
    const fresh = list.find((c) => !before.has(c.id)) ?? list[0];
    if (fresh) setCardId(fresh.id);
    return fresh?.id ?? "";
  }

  async function submit() {
    setError("");
    if (uid === id) return setError("This is your own listing, so you can't book yourself. Sign in with a different customer account to test a booking.");
    if (!chosen || !day || startMin === null || endMin === null || hours <= 0) return setError("Please choose a day, a start time and an end time.");
    const start = new Date(nyToMs(day.y, day.m, day.d, startMin));
    if (!(start.getTime() > Date.now())) return setError("Please choose a time in the future.");
    if (!addrId) return setError("Please choose where you need care.");
    // No saved card yet: open the secure checkout page now (card is saved, not charged until the caregiver accepts).
    let useCard = cardId;
    if (!useCard) { useCard = await addCard(); if (!useCard) return; }
    const a = addrs.find((x) => x.id === addrId);
    const c = cards.find((x) => x.id === useCard) ?? { brand: "card", last4: "" };
    setReview({
      start, card: useCard,
      rows: [
        ["Service", `${SERVICES[chosen.service]} with ${name}`],
        ["When", `${DAYS[new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay()]}, ${MONTHS[day.m - 1]} ${day.d} · ${t12(startMin)} – ${t12(endMin)} (${lenText(hours)})`],
        ...(a ? [["Where", `${a.street}, ${a.city}`]] : []),
        ...(optSel.length ? [["Options", opts.filter((o) => optSel.includes(o.id)).map((o) => o.label).join(", ")]] : []),
        ...(recurring ? [["Repeats", `${recDays === 7 ? "Weekly" : "Every 2 weeks"} · ${recCount} visits`]] : []),
      ] as string[][],
      total: `$${total.toFixed(2)}${recurring ? " per visit" : ""}`,
    });
  }

  async function send(start: Date, payCard: string) {
    if (!chosen) return;
    setBusy(true);
    const seriesId = recurring ? "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => { const r = Math.floor(Math.random() * 16); return (ch === "x" ? r : (r & 3) | 8).toString(16); }) : null;
    const createdIds: string[] = [];
    const skipped: string[] = [];
    let failure: string | null = null;
    for (let k = 0; k < visits; k++) {
      const at = new Date(start.getTime() + k * recDays * 86400000);
      const { data: row, error: err } = await supabase.from("bookings").insert({
        customer_id: uid, provider_id: id, listing_id: listingId, starts_at: at.toISOString(), hours, notes: notes.trim() || null,
        address_id: addrId, head_count: n, payment_method_id: payCard, one_time_card: false,
        ...(optSel.length ? { option_ids: optSel } : {}),
        ...(seriesId ? { series_id: seriesId, series_index: k + 1, series_total: visits } : {}),
      }).select("id").single();
      if (err || !row) {
        if (k === 0) { failure = err?.message ?? "failed"; break; }
        skipped.push(`${MONTHS[at.getMonth()]} ${at.getDate()}`);
      } else createdIds.push(row.id);
    }
    if (failure) {
      setBusy(false);
      return setError(failure.includes("row-level security") ? "This caregiver isn't approved yet, so they can't take bookings. Customers will only see them once they are approved." : failure.startsWith("blocked") ? "You can't book this caregiver." : failure.startsWith("too soon") ? "This caregiver needs more notice for that time. Please choose a later time." : failure.includes("not available") ? "That caregiver isn't available at that time." : "We couldn't send your request. Please try again.");
    }
    callApi("/api/notifications/flush");
    // Caregivers with auto-accept confirm right away.
    let auto = false;
    for (const cid of createdIds) { const a = await callApi<{ auto?: boolean }>(`/api/bookings/${cid}/auto`); auto = auto || !!a.data.auto; }
    setBusy(false);
    const extra = skipped.length ? `\nSkipped because the caregiver isn't available: ${skipped.join(", ")}.` : "";
    Alert.alert(auto ? "Booking confirmed" : "Request sent", (auto ? `${name} accepted right away.` : `${name} will be notified. You are only charged when they accept.`) + extra);
    router.replace("/(tabs)/bookings");
  }

  if (loading) return <ActivityIndicator style={{ marginTop: 60 }} color={C.green} />;
  if (!chosen) return <Text style={{ padding: 24, color: C.text }}>This caregiver has no services available.</Text>;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, maxWidth: 720, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
       <View style={{ backgroundColor: "#fff", borderRadius: 24, borderWidth: 1, borderColor: C.border, padding: 18 }}>
        {uid === id ? (<View style={{ backgroundColor: "#FFF3E0", borderColor: "#F0B35A", borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 12 }}><Text style={{ color: "#8A4B00", fontWeight: "800" }}>This is your own listing</Text><Text style={{ color: "#8A4B00", marginTop: 2 }}>You can't book yourself. This is only a preview of what customers see. To test a booking, sign in with a different customer account.</Text></View>) : null}
        <Text style={{ fontSize: 26, fontWeight: "800", color: C.text }}>Book {name}</Text>
        {listings.length > 1 && !listings.some((l) => l.id === listingParam) ? (<><H t="Service" /><View style={{ flexDirection: "row", flexWrap: "wrap" }}>{listings.map((l) => <Chipbtn key={l.id} text={`${SERVICES[l.service]} · ${usdRate(Number(l.hourly_rate))}/hr`} on={l.id === listingId} onPress={() => setListingId(l.id)} />)}</View></>) : <Text style={{ color: C.muted, marginTop: 4 }}>{SERVICES[chosen.service]} · {usdRate(Number(chosen.hourly_rate))}/hr · minimum {Number(chosen.min_hours)} hr</Text>}

        <H t="Day" />
        <MonthCal days={days} day={day} ok={hasSlot} onPick={(d) => { setDay(d); setStartMin(null); setEndMin(null); }} />
        {day ? (<>
          <H t="From" />
          <TimeGrid count={startList.length}>{startList.map((s) => <Chipbtn key={s.t} text={t12(s.t)} on={startMin === s.t} off={!s.ok} onPress={() => { setStartMin(s.t); setEndMin(null); }} />)}</TimeGrid>
        </>) : <Text style={{ color: C.muted, marginTop: 8 }}>Times are in New York time.</Text>}
        {startMin !== null ? (<>
          <H t="To" />
          <TimeGrid count={endList.length}>{endList.map((s) => <Chipbtn key={s.t} text={t12(s.t)} on={endMin === s.t} off={!s.ok} onPress={() => setEndMin(s.t)} />)}</TimeGrid>
        </>) : null}

        {useCount && chosen ? (<>
          <H t={countLabel(chosen.service)} />
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pressable onPress={() => setCount(Math.max(1, n - 1))} style={stepper}><Text style={stepText}>−</Text></Pressable>
            <Text style={{ fontSize: 20, fontWeight: "800", marginHorizontal: 18, color: C.text }}>{n}</Text>
            <Pressable onPress={() => setCount(Math.min(maxCount, n + 1))} style={stepper}><Text style={stepText}>+</Text></Pressable>
          </View>
          <Text style={{ color: C.muted, marginTop: 6 }}>{usdRate(Number(chosen.hourly_rate))}/hr includes {chosen.included_count ?? 1} {countNoun(chosen.service, chosen.included_count ?? 1)}.{Number(chosen.extra_rate) > 0 ? ` Then +${usdRate(Number(chosen.extra_rate))}/hr for each additional one.` : ""}</Text>
        </>) : null}

        {opts.length ? (["pet_type", "pet_service", "care_type", "age_group"] as const).filter((cat) => opts.some((o) => o.category === cat)).map((cat) => (
          <View key={cat}>
            <H t={ASK[cat]} />
            {opts.filter((o) => o.category === cat).map((o) => (
              <CheckRow key={o.id} text={o.label} right={o.extra_hourly > 0 ? `+$${o.extra_hourly.toFixed(0)}/hr` : "included"} on={optSel.includes(o.id)} onPress={() => setOptSel((cur) => (cur.includes(o.id) ? cur.filter((x) => x !== o.id) : [...cur, o.id]))} />
            ))}
          </View>
        )) : null}

        <View style={{ height: 18 }} />
        <CheckRow text="Make this a recurring booking" on={recurring} onPress={() => setRecurring((v) => !v)} />
        {recurring ? (<>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            <Chipbtn text="Every week" on={recDays === 7} onPress={() => setRecDays(7)} />
            <Chipbtn text="Every 2 weeks" on={recDays === 14} onPress={() => setRecDays(14)} />
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {[2, 3, 4, 6, 8, 12].map((v) => <Chipbtn key={v} text={`${v} visits`} on={recCount === v} onPress={() => setRecCount(v)} />)}
          </View>
        </>) : null}

        <H t="Where do you need care?" />
        <Text style={{ color: C.muted, marginBottom: 8 }}>Shared with the caregiver only after they accept.</Text>
        <AddrSelect addrs={addrs} value={newAddr ? "__new" : addrId} onChange={(v) => { if (v === "__new") { setNewAddr({ street: "", city: "", state: "", zip: "" }); } else { setNewAddr(null); setAddrId(v); } }} />
        {newAddr ? (<View style={{ marginTop: 10 }}>
          <Field label="Street" value={newAddr.street} onChangeText={(v) => setNewAddr({ ...newAddr, street: v })} />
          <Field label="City" value={newAddr.city} onChangeText={(v) => setNewAddr({ ...newAddr, city: v })} />
          <Field label="State (2 letters)" value={newAddr.state} onChangeText={(v) => setNewAddr({ ...newAddr, state: v })} autoCapitalize="characters" maxLength={2} />
          <Field label="ZIP" value={newAddr.zip} onChangeText={(v) => setNewAddr({ ...newAddr, zip: v })} keyboardType="number-pad" maxLength={5} />
          <Button title="Save address" onPress={saveAddress} />
        </View>) : null}

        <H t="Details for the provider" />
        <Field value={notes} onChangeText={setNotes} multiline placeholder="Pet or home details, anything they should know" style={{ minHeight: 80, textAlignVertical: "top" }} />

        {hours > 0 ? <Text style={{ fontSize: 20, fontWeight: "800", color: C.text, marginTop: 8 }}>Total: ${total.toFixed(2)} <Text style={{ fontSize: 14, fontWeight: "400", color: C.muted }}>({lenText(hours)} × {usdRate(eff)}/hr){recurring ? ` per visit, ${recCount} visits` : ""}</Text></Text> : null}
        <View style={{ marginTop: 12 }}><Err text={error} /></View>
        <Button title={hours > 0 ? "Send booking request" : "Choose a time to continue"} onPress={submit} busy={busy || cardBusy} disabled={hours <= 0} />
        <Text style={{ color: C.muted, textAlign: "center", marginTop: 12 }}>You are charged only when the caregiver accepts.</Text>
       </View>
      </ScrollView>
      <Modal visible={!!review} transparent animationType="slide" onRequestClose={() => setReview(null)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" }} onPress={() => setReview(null)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: "#fff", borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, paddingBottom: 30, width: "100%", maxWidth: 560, alignSelf: "center" }}>
            <Text style={{ fontSize: 24, fontWeight: "800", color: C.text }}>Review your request</Text>
            <View style={{ marginTop: 12 }}>
              {review?.rows.map(([k, v]) => (
                <View key={k} style={{ flexDirection: "row", paddingVertical: 11, borderTopWidth: 1, borderColor: "#EEF0E6" }}>
                  <Text style={{ width: 80, color: C.muted, fontSize: 15 }}>{k}</Text>
                  <Text style={{ flex: 1, color: C.text, fontSize: 15, fontWeight: "600" }}>{v}</Text>
                </View>
              ))}
            </View>
            <View style={{ borderTopWidth: 1, borderColor: "#EEF0E6", paddingTop: 11, paddingBottom: 12 }}>
              <Text style={{ color: C.muted, fontSize: 15, marginBottom: 6 }}>Pay with</Text>
              {cards.map((c) => {
                const on = review?.card === c.id;
                return (
                  <Pressable key={c.id} onPress={() => { setCardId(c.id); setReview((r) => (r ? { ...r, card: c.id } : r)); }} style={{ flexDirection: "row", alignItems: "center", borderWidth: 1.5, borderColor: on ? C.green : C.border, backgroundColor: on ? "#EEF6F1" : "#fff", borderRadius: 12, padding: 12, marginBottom: 8 }}>
                    <Text style={{ color: C.green, fontSize: 18, width: 26 }}>{on ? "●" : "○"}</Text>
                    <Text style={{ flex: 1, color: C.text, fontWeight: "600", fontSize: 15 }}>{c.brand.toUpperCase()} •••• {c.last4}</Text>
                    <Text style={{ color: C.muted, fontSize: 13 }}>Exp {String(c.exp_month).padStart(2, "0")}/{String(c.exp_year).slice(-2)}</Text>
                  </Pressable>
                );
              })}
              <Pressable disabled={cardBusy} onPress={async () => { const snap = review; if (!snap) return; setReview(null); const nid = await addCard(); setReview({ ...snap, card: nid || snap.card }); }} style={{ borderWidth: 1, borderColor: C.green, borderRadius: 12, paddingVertical: 12, alignItems: "center", opacity: cardBusy ? 0.6 : 1 }}>
                <Text style={{ color: C.green, fontWeight: "700", fontSize: 15 }}>{cardBusy ? "Opening checkout…" : "+ Add a new card"}</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#EEF6F1", borderRadius: 14, padding: 14, marginTop: 6 }}>
              <Text style={{ color: C.text, fontSize: 16, fontWeight: "600" }}>Estimated total</Text>
              <Text style={{ color: C.green, fontSize: 24, fontWeight: "800" }}>{review?.total}</Text>
            </View>
            <Text style={{ color: C.muted, marginTop: 12, lineHeight: 20 }}>You are only charged when {name} accepts. Free cancellation up to {cancelHours} hours before.</Text>
            <View style={{ marginTop: 16 }}>
              <Button title="Send request" onPress={() => { const r = review; setReview(null); if (r) void send(r.start, r.card); }} />
              <View style={{ height: 8 }} />
              <Button title="Edit" kind="line" onPress={() => setReview(null)} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}
const stepper = { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.border, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: "#fff" };
const stepText = { fontSize: 22, color: C.green, fontWeight: "700" as const };
