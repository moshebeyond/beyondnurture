import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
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
  const maxCount = useCount ? chosen!.max_count ?? 10 : 1;
  const n = useCount ? Math.min(Math.max(1, count), maxCount) : 1;
  const optExtra = opts.filter((o) => optSel.includes(o.id)).reduce((a, o) => a + o.extra_hourly, 0);
  const eff = chosen ? ratePerHour(chosen.hourly_rate, useCount ? Number(chosen.extra_rate ?? 0) : 0, n, chosen.included_count ?? 1) + optExtra : 0;
  const total = hours > 0 ? eff * hours : 0;
  const visits = recurring ? recCount : 1;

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
  async function addCard() {
    setError(""); setCardBusy(true);
    const before = new Set(cards.map((c) => c.id));
    const r = await callApi<{ client_secret?: string }>("/api/stripe/setup-intent");
    if (!r.ok || !r.data.client_secret) { setCardBusy(false); return setError(r.data.error ?? "Could not open the secure card page."); }
    const init = await initPaymentSheet({ merchantDisplayName: "Nurtche", setupIntentClientSecret: r.data.client_secret, returnURL: "nurtche://stripe-redirect" });
    if (init.error) { setCardBusy(false); return setError(init.error.message); }
    const res = await presentPaymentSheet();
    if (res.error && res.error.code !== "Canceled") { setCardBusy(false); return setError(res.error.message); }
    await new Promise((r2) => setTimeout(r2, 800));
    const list = await loadCards();
    setCardBusy(false);
    const fresh = list.find((c) => !before.has(c.id));
    if (fresh) setCardId(fresh.id);
  }

  function submit() {
    setError("");
    if (!chosen || !day || startMin === null || endMin === null || hours <= 0) return setError("Please choose a day, a start time and an end time.");
    const start = new Date(nyToMs(day.y, day.m, day.d, startMin));
    if (!(start.getTime() > Date.now())) return setError("Please choose a time in the future.");
    if (!addrId) return setError("Please choose where you need care.");
    if (!cardId) return setError("Please add a payment card first. You are only charged when the caregiver accepts.");
    const a = addrs.find((x) => x.id === addrId);
    const c = cards.find((x) => x.id === cardId);
    const lines = [
      `${SERVICES[chosen.service]} with ${name}`,
      `${DAYS[new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay()]} ${MONTHS[day.m - 1]} ${day.d}, ${t12(startMin)} to ${t12(endMin)} (${lenText(hours)})`,
      a ? `${a.street}, ${a.city}` : "",
      c ? `${c.brand.toUpperCase()} •••• ${c.last4}` : "",
      opts.filter((o) => optSel.includes(o.id)).map((o) => o.label).join(", "),
      recurring ? `Repeats ${recDays === 7 ? "weekly" : "every 2 weeks"}: ${recCount} visits` : "",
      `Estimated total: $${total.toFixed(2)}${recurring ? " per visit" : ""}`,
      `You are only charged when ${name} accepts. Free cancellation up to ${cancelHours} hours before.`,
    ].filter(Boolean);
    Alert.alert("Review your request", lines.join("\n"), [{ text: "Edit", style: "cancel" }, { text: "Send request", onPress: () => void send(start) }]);
  }

  async function send(start: Date) {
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
        address_id: addrId, head_count: n, payment_method_id: cardId, one_time_card: false,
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
      return setError(failure.startsWith("blocked") ? "You can't book this caregiver." : failure.startsWith("too soon") ? "This caregiver needs more notice for that time. Please choose a later time." : failure.includes("not available") ? "That caregiver isn't available at that time." : "We couldn't send your request. Please try again.");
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
        <Text style={{ fontSize: 26, fontWeight: "800", color: C.text }}>Book {name}</Text>
        {listings.length > 1 && !listings.some((l) => l.id === listingParam) ? (<><H t="Service" /><View style={{ flexDirection: "row", flexWrap: "wrap" }}>{listings.map((l) => <Chipbtn key={l.id} text={`${SERVICES[l.service]} · ${usdRate(Number(l.hourly_rate))}/hr`} on={l.id === listingId} onPress={() => setListingId(l.id)} />)}</View></>) : <Text style={{ color: C.muted, marginTop: 4 }}>{SERVICES[chosen.service]} · {usdRate(Number(chosen.hourly_rate))}/hr · minimum {Number(chosen.min_hours)} hr</Text>}

        <H t="Day" />
        <MonthCal days={days} day={day} ok={hasSlot} onPick={(d) => { setDay(d); setStartMin(null); setEndMin(null); }} />
        {day ? (<>
          <H t="From" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>{startList.map((s) => <Chipbtn key={s.t} text={t12(s.t)} on={startMin === s.t} off={!s.ok} onPress={() => { setStartMin(s.t); setEndMin(null); }} />)}</ScrollView>
        </>) : <Text style={{ color: C.muted, marginTop: 8 }}>Times are in New York time.</Text>}
        {startMin !== null ? (<>
          <H t="To" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>{endList.map((s) => <Chipbtn key={s.t} text={t12(s.t)} on={endMin === s.t} off={!s.ok} onPress={() => setEndMin(s.t)} />)}</ScrollView>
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
        {!addrs.length && !newAddr ? <Text style={{ color: C.muted, marginBottom: 8 }}>Shared with the caregiver only after they accept.</Text> : null}
        {addrs.map((a) => (
          <Pressable key={a.id} onPress={() => setAddrId(a.id)}>
            <Card style={{ borderColor: a.id === addrId ? C.green : C.border, borderWidth: a.id === addrId ? 2 : 1, marginBottom: 8 }}><Text style={{ color: C.text, fontWeight: "600" }}>{a.street}</Text><Text style={{ color: C.muted }}>{a.city}, {a.state} {a.zip}</Text></Card>
          </Pressable>
        ))}
        {newAddr ? (<Card>
          <Field label="Street" value={newAddr.street} onChangeText={(v) => setNewAddr({ ...newAddr, street: v })} />
          <Field label="City" value={newAddr.city} onChangeText={(v) => setNewAddr({ ...newAddr, city: v })} />
          <Field label="State (2 letters)" value={newAddr.state} onChangeText={(v) => setNewAddr({ ...newAddr, state: v })} autoCapitalize="characters" maxLength={2} />
          <Field label="ZIP" value={newAddr.zip} onChangeText={(v) => setNewAddr({ ...newAddr, zip: v })} keyboardType="number-pad" maxLength={5} />
          <Button title="Save address" onPress={saveAddress} />
        </Card>) : <Button title="Add an address" kind="line" onPress={() => setNewAddr({ street: "", city: "", state: "", zip: "" })} />}

        <H t="Payment card" />
        <Text style={{ color: C.muted, marginBottom: 8 }}>You are only charged when the caregiver accepts. Free cancellation up to {cancelHours} hours before.</Text>
        {cards.map((c) => (
          <Pressable key={c.id} onPress={() => setCardId(c.id)}>
            <Card style={{ borderColor: c.id === cardId ? C.green : C.border, borderWidth: c.id === cardId ? 2 : 1, marginBottom: 8 }}><Text style={{ color: C.text, fontWeight: "600" }}>{c.brand.toUpperCase()} •••• {c.last4}</Text><Text style={{ color: C.muted }}>Expires {String(c.exp_month).padStart(2, "0")}/{String(c.exp_year).slice(-2)}</Text></Card>
          </Pressable>
        ))}
        <Button title={cards.length ? "Add another card" : "Add a card"} kind="line" onPress={addCard} busy={cardBusy} />

        <H t="Details for the provider" />
        <Field value={notes} onChangeText={setNotes} multiline placeholder="Pet or home details, anything they should know" style={{ minHeight: 80, textAlignVertical: "top" }} />

        {hours > 0 ? <Text style={{ fontSize: 20, fontWeight: "800", color: C.text, marginTop: 8 }}>Total: ${total.toFixed(2)} <Text style={{ fontSize: 14, fontWeight: "400", color: C.muted }}>({lenText(hours)} × {usdRate(eff)}/hr){recurring ? ` per visit, ${recCount} visits` : ""}</Text></Text> : null}
        <View style={{ marginTop: 12 }}><Err text={error} /></View>
        <Button title={hours > 0 ? "Send booking request" : "Choose a time to continue"} onPress={submit} busy={busy} disabled={hours <= 0} />
        <Text style={{ color: C.muted, textAlign: "center", marginTop: 12 }}>You are charged only when the caregiver accepts.</Text>
       </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
const stepper = { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.border, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: "#fff" };
const stepText = { fontSize: 22, color: C.green, fontWeight: "700" as const };
