import OptionPicker, { OptDraft } from "../../components/OptionPicker";
import { useCallback, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Alert, Linking, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import * as WebBrowser from "expo-web-browser";
import { useFocusEffect, useRouter } from "expo-router";
import { supabase, SERVICES, Service } from "../../lib/supabase";
import { callApi } from "../../lib/api";
import { C, money } from "../../lib/theme";
import { Button, Card as BaseCard, Chip, Err, Field } from "../../components/ui";
import ListingEditor, { Listing } from "../../components/ListingEditor";
import HoursEditor from "../../components/HoursEditor";
import TimeOffEditor from "../../components/TimeOffEditor";
import MediaEditor from "../../components/MediaEditor";
import LanguageChips from "../../components/LanguageChips";
import RewardsCard from "../../components/RewardsCard";

const US_STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"];
type Prov = { lat: number | null; display_name: string; status: string; photo_url: string | null; cancel_hours: number; auto_accept: boolean | null; background_status: string | null; background_cleared: boolean | null; bg_fee_waived?: boolean };
type Pay = { payoutsEnabled: boolean; detailsSubmitted: boolean; hasConnect: boolean };
type Payout = { id: string; amount: number; status: string; created: number };
const CG = { bg: "#EEF3EE", dark: "#0B4F40", border: "#BFD3C7" };
const Card = ({ children, style }: { children: React.ReactNode; style?: object }) => <BaseCard style={{ borderColor: CG.border, ...style }}>{children}</BaseCard>;
const Section = ({ t, children }: { t: string; children: React.ReactNode }) => <><Text style={{ fontSize: 13, fontWeight: "800", color: C.muted, letterSpacing: 1, textTransform: "uppercase", marginTop: 22, marginBottom: 8 }}>{t}</Text>{children}</>;

export default function Work() {
  const router = useRouter();
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const [showAdd, setShowAdd] = useState(false);
  const [newOpts, setNewOpts] = useState<OptDraft>({});
  const [tab, setTab] = useState<"overview" | "listings" | "settings">(tabParam === "listings" || tabParam === "settings" ? tabParam : "overview");
  const [counts, setCounts] = useState({ req: 0, up: 0, done: 0 });
  const [uid, setUid] = useState("");
  const [p, setP] = useState<Prov | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [pay, setPay] = useState<Pay | null>(null);
  const [payFail, setPayFail] = useState(false);
  const [bal, setBal] = useState<{ available: number; pending: number } | null>(null);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [keep, setKeep] = useState({ pending: 0, done: 0 });
  const [name, setName] = useState("");
  const [cancelHours, setCancelHours] = useState("5");
  const [langs, setLangs] = useState<string[]>([]);
  const [notice, setNotice] = useState("1");
  const [zip, setZip] = useState("");
  const [newSvc, setNewSvc] = useState<Service | "">("");
  const [newRate, setNewRate] = useState("");
  const [bgState, setBgState] = useState("");
  const [bgConsent, setBgConsent] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");

  const loadListings = useCallback(async (id: string) => {
    const { data } = await supabase.from("provider_listings").select("id, service, hourly_rate, bio, travel_radius_miles, min_hours, max_count, extra_rate, included_count, min_notice_hours, auto_accept").eq("provider_id", id).order("created_at");
    setListings((data ?? []) as Listing[]);
  }, []);

  useFocusEffect(useCallback(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const me = s.session?.user.id;
      if (!me) return;
      setUid(me);
      const { data } = await supabase.from("provider_profiles").select("lat, display_name, status, photo_url, cancel_hours, auto_accept, background_status, background_cleared, bg_fee_waived, languages, min_notice_hours").eq("id", me).maybeSingle();
      const pr = data as (Prov & { languages?: string[] | null; min_notice_hours?: number | null }) | null;
      setP(pr);
      if (pr) { setName(pr.display_name); setCancelHours(String(pr.cancel_hours ?? 5)); setLangs(pr.languages ?? []); setNotice(String(pr.min_notice_hours ?? 1)); }
      await loadListings(me);
      const { data: up } = await supabase.from("user_private").select("zip").eq("id", me).maybeSingle();
      setZip(String(up?.zip ?? "").slice(0, 5));
      const { data: bk } = await supabase.from("bookings").select("status, payment_status, amount_cents, fee_cents").eq("provider_id", me);
      setCounts({ req: (bk ?? []).filter((b) => b.status === "requested").length, up: (bk ?? []).filter((b) => b.status === "confirmed").length, done: (bk ?? []).filter((b) => b.status === "completed").length });
      const net = (b: { amount_cents: number | null; fee_cents: number | null }) => (b.amount_cents ?? 0) - (b.fee_cents ?? 0);
      setKeep({
        pending: (bk ?? []).filter((b) => b.status === "confirmed" && b.payment_status === "paid").reduce((t, b) => t + net(b), 0),
        done: (bk ?? []).filter((b) => b.status === "completed").reduce((t, b) => t + net(b), 0),
      });
      callApi<Pay>("/api/stripe/sync").then((r) => { if (r.ok) { setPay(r.data as Pay); setPayFail(false); } else setPayFail(true); });
      callApi<{ payouts: Payout[]; balance: { available: number; pending: number } | null }>("/api/stripe/payouts").then((r) => { if (r.ok) { setPayouts(r.data.payouts ?? []); setBal(r.data.balance ?? null); } });
    })();
  }, [loadListings]));

  function setupPayouts() {
    setErr("");
    router.push("/payout-setup");
  }
  async function toggleAuto(v: boolean) {
    setP((x) => (x ? { ...x, auto_accept: v } : x));
    await supabase.from("provider_profiles").update({ auto_accept: v }).eq("id", uid);
  }
  async function saveProfile() {
    setMsg(""); setErr("");
    const ch = Number(cancelHours);
    if (!name.trim()) return setErr("Please enter the name customers will see.");
    if (!(ch >= 0 && ch <= 168)) return setErr("Cancellation window must be between 0 and 168 hours.");
    setBusy("prof");
    const { error } = await supabase.from("provider_profiles").update({ display_name: name.trim(), cancel_hours: ch, languages: langs, min_notice_hours: Number(notice) || 1 }).eq("id", uid);
    setBusy("");
    if (error) return setErr("Could not save. Please try again.");
    setMsg("Profile saved.");
  }
  async function pickPhoto() {
    setErr(""); setMsg("");
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (res.canceled || !res.assets[0]) return;
    setBusy("photo");
    try {
      const buf = await (await fetch(res.assets[0].uri)).arrayBuffer();
      const path = `${uid}/avatar.jpg`;
      const up = await supabase.storage.from("avatars").upload(path, buf, { upsert: true, contentType: "image/jpeg" });
      if (up.error) throw new Error(up.error.message);
      const url = `${supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
      const { error } = await supabase.from("provider_profiles").update({ photo_url: url }).eq("id", uid);
      if (error) throw new Error("save");
      setP((x) => (x ? { ...x, photo_url: url } : x));
      setMsg("Photo updated.");
    } catch { setErr("The photo didn't upload. Please try again."); }
    setBusy("");
  }
  async function saveZip() {
    setMsg(""); setErr("");
    const r = await callApi<{ zip: string; city: string }>("/api/provider/zip", { zip });
    if (r.ok) setMsg(`Saved. You'll show up for customers near ${r.data.city}.`); else setErr(r.data.error ?? "Could not save your ZIP code.");
  }
  async function addService() {
    setMsg(""); setErr("");
    const rate = Number(newRate);
    if (!newSvc) return setErr("Choose a service.");
    if (!(rate >= 5 && rate <= 500)) return setErr("Enter an hourly rate between $5 and $500.");
    const { error } = await supabase.rpc("add_listing", { p_service: newSvc, p_rate: rate, p_bio: null });
    if (error) return setErr(error.message.startsWith("senior_license:") ? error.message.slice(15).trim() : error.message.includes("already") ? "You already offer that service." : "Could not add the service.");
    const { data: nl } = await supabase.from("provider_listings").select("id").eq("provider_id", uid).eq("service", newSvc).maybeSingle();
    const orows = Object.entries(newOpts).flatMap(([category, list]) => list.map((o) => ({ listing_id: nl?.id, category, label: o.label, extra_hourly: Math.max(0, Math.min(200, Number(o.extra) || 0)) })));
    if (nl?.id && orows.length) await supabase.from("listing_options").insert(orows);
    setNewOpts({});
    setNewSvc(""); setNewRate(""); setMsg("Service added. Set its details below."); loadListings(uid);
  }
  async function openCheck() {
    setErr(""); setBusy("bglink");
    const r = await callApi<{ url?: string }>("/api/checkr/link");
    setBusy("");
    if (r.ok && r.data.url) { Linking.openURL(r.data.url); return; }
    setErr(r.data.error ?? "Could not open your check.");
  }
  async function startCheck() {
    setErr(""); setBusy("bg");
    const r = await callApi<{ url?: string; session_id?: string; waived?: boolean }>("/api/checkr/pay", { state: bgState, consent: bgConsent, app: true });
    if (r.ok && r.data.waived) { setBusy(""); setMsg("Your fee is waived. Checkr is emailing you a private link to start your check."); setP((x) => (x ? { ...x, background_status: "invitation_sent" } : x)); return; }
    if (!r.ok || !r.data.url) { setBusy(""); return setErr(r.data.error ?? "Could not start the payment."); }
    await WebBrowser.openBrowserAsync(r.data.url);
    const c = await callApi<{ started?: boolean }>("/api/checkr/complete", { session_id: r.data.session_id });
    setBusy("");
    if (!c.ok) return setErr(c.data.error ?? "We could not confirm your payment yet. Please try again in a minute.");
    setP((x) => (x ? { ...x, background_status: "invitation_sent" } : x));
  }

  if (!p) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  const bs = p.background_status ?? "not_started";
  const have = new Set(listings.map((l) => l.service));
  return (
    <View style={{ flex: 1, backgroundColor: CG.bg }}>
    <View style={{ backgroundColor: CG.dark, paddingHorizontal: 12, paddingVertical: 10 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {([["overview", "Overview"], ["requests", counts.req ? `Requests (${counts.req})` : "Requests"], ["listings", "My listings"], ["settings", "Settings"]] as const).map(([k, label]) => {
          const on = tab === k;
          return (
            <Pressable key={k} onPress={() => (k === "requests" ? router.push("/(tabs)/bookings") : setTab(k))} style={{ paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, marginRight: 6, backgroundColor: on ? "#fff" : "transparent" }}>
              <Text style={{ color: on ? CG.dark : "#fff", fontWeight: "700", fontSize: 16 }}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 60, maxWidth: 900, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
      {tab === "overview" ? (<>
      <Text style={{ fontSize: 32, fontWeight: "800", color: CG.dark }}>Welcome back, {p.display_name.split(" ")[0]}</Text>
      <Text style={{ color: C.muted, marginTop: 2, marginBottom: 14 }}>Here is how your work is going.</Text>
      <View style={{ flexDirection: "row", gap: 10, marginBottom: 14 }}>
        {([["New requests", counts.req], ["Upcoming jobs", counts.up], ["Jobs done", counts.done]] as const).map(([l, v]) => (
          <View key={l} style={{ flex: 1, backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: CG.border, paddingVertical: 14, paddingHorizontal: 12 }}>
            <Text style={{ fontSize: 30, fontWeight: "800", color: CG.dark }}>{v}</Text>
            <Text style={{ color: C.muted, fontSize: 13 }}>{l}</Text>
          </View>
        ))}
      </View>
      {counts.req > 0 ? <Pressable onPress={() => router.push("/(tabs)/bookings")} style={{ backgroundColor: "#E0662F", borderRadius: 16, padding: 16, marginBottom: 14 }}><Text style={{ color: "#fff", fontWeight: "800", fontSize: 17 }}>You have {counts.req} new request{counts.req === 1 ? "" : "s"}. Review now →</Text></Pressable> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Pressable onPress={pickPhoto}><Image source={p.photo_url ? { uri: p.photo_url } : undefined} style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.greenSoft }} contentFit="cover" /></Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 20, fontWeight: "800", color: C.text }}>{p.display_name}</Text>
          <View style={{ flexDirection: "row", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
            <Chip text={p.status === "approved" ? "Approved" : "Waiting for approval"} bg={p.status === "approved" ? C.greenSoft : C.amberBg} color={p.status === "approved" ? C.greenDark : C.amberText} />
            {p.background_cleared ? <Chip text="✓ Background checked" /> : null}
          </View>
          <Pressable onPress={pickPhoto}><Text style={{ color: C.green, fontWeight: "600", marginTop: 6 }}>{busy === "photo" ? "Uploading…" : "Change photo"}</Text></Pressable>
        </View>
      </View>
      {(() => {
        const checks: [boolean, string][] = [
          [p.status === "approved", "Approved by Nurtche"],
          [!!p.photo_url, "Profile photo added"],
          [p.lat != null, "ZIP code set"],
          [listings.length > 0, "At least one service listed"],
        ];
        const live = checks.every(([ok]) => ok);
        return (
          <Card style={{ marginTop: 14, borderColor: live ? C.green : "#E0662F", backgroundColor: live ? "#F3FAF6" : "#FFF4EC" }}>
            <Text style={{ fontWeight: "800", fontSize: 17, color: live ? C.greenDark : "#8A3A12" }}>{live ? "● You're visible to customers" : "Customers can't see you yet"}</Text>
            {checks.map(([ok, label]) => (
              <Text key={label} style={{ marginTop: 6, color: ok ? C.muted : C.text, fontWeight: ok ? "400" : "700" }}>{ok ? "✓ " : "✗ "}{label}{!ok && label.startsWith("Profile photo") ? ": tap your photo above" : ""}</Text>
            ))}
          </Card>
        );
      })()}
      {msg ? <Text style={{ color: C.green, fontWeight: "600", marginTop: 10 }}>{msg}</Text> : null}
      <View style={{ marginTop: 10 }}><Err text={err} /></View>

      <Section t="Money">
        <Card>
          <Text style={{ color: C.muted }}>Coming up (confirmed jobs, after fees)</Text><Text style={{ fontSize: 24, fontWeight: "800", color: C.green }}>{money(keep.pending)}</Text>
          <Text style={{ color: C.muted, marginTop: 8 }}>Earned from completed jobs</Text><Text style={{ fontSize: 20, fontWeight: "800", color: C.text }}>{money(keep.done)}</Text>
          {bal ? <Text style={{ color: C.muted, marginTop: 8 }}>In your payout account: {money(bal.available)} available, {money(bal.pending)} pending</Text> : null}
          {payouts.slice(0, 5).map((x) => <Text key={x.id} style={{ color: C.text, marginTop: 4 }}>{new Date(x.created * 1000).toLocaleDateString()} · {money(x.amount)} · {x.status.replace("_", " ")}</Text>)}
        </Card>
        <Card>
          <Text style={{ fontWeight: "700", color: C.text }}>Payouts</Text>
          <Text style={{ color: pay?.payoutsEnabled ? C.green : C.muted, marginVertical: 6 }}>{pay === null ? (payFail ? "We couldn't check your payout status. Pull down to refresh, or set up payouts below." : "Checking…") : pay.payoutsEnabled ? "✓ Payouts are on. Earnings go to your bank automatically." : pay.hasConnect ? "Finish setting up so you can get paid." : "Set up payouts so you can get paid."}</Text>
          {!pay?.payoutsEnabled && (pay || payFail) ? <Button title={pay?.hasConnect ? "Continue payout setup" : "Set up payouts"} onPress={setupPayouts} busy={busy === "pay"} /> : null}
        </Card>
      </Section>

      <Section t="Rewards"><RewardsCard /></Section>
      </>) : null}

      {tab === "listings" ? (<>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <Text style={{ fontSize: 32, fontWeight: "800", color: CG.dark }}>My listings</Text>
        {(Object.keys(SERVICES) as Service[]).some((k) => !have.has(k)) ? <Pressable onPress={() => setShowAdd((v) => !v)} style={{ backgroundColor: "#E0662F", borderRadius: 999, paddingHorizontal: 20, paddingVertical: 12 }}><Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>{showAdd ? "Close" : "+ Create listing"}</Text></Pressable> : null}
      </View>
      {msg ? <Text style={{ color: C.green, fontWeight: "600", marginBottom: 10 }}>{msg}</Text> : null}
      <Err text={err} />

      <Section t="Auto-accept">
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={{ fontWeight: "700", color: C.text }}>Auto-accept bookings</Text>
              <Text style={{ color: C.muted, marginTop: 2 }}>{p.auto_accept ? "On for all my services (unless a service says otherwise)." : "Off. You tap Accept on each request."}</Text>
            </View>
            <Switch value={!!p.auto_accept} onValueChange={toggleAuto} trackColor={{ true: C.green }} />
          </View>
        </Card>
      </Section>

      <View>
        {showAdd ? (<>
        <Card>
          <Text style={{ fontWeight: "700", color: C.text, marginBottom: 8 }}>Add a service</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
            {(Object.keys(SERVICES) as Service[]).filter((k) => !have.has(k)).map((k) => (
              <Pressable key={k} onPress={() => { setNewSvc(k); setNewOpts({}); }} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: newSvc === k ? C.green : C.border, backgroundColor: newSvc === k ? C.green : "#fff" }}><Text style={{ color: newSvc === k ? "#fff" : C.text, fontWeight: "600" }}>{SERVICES[k]}</Text></Pressable>
            ))}
          </View>
          <Field label="Hourly rate ($)" value={newRate} onChangeText={setNewRate} keyboardType="decimal-pad" />
          {newSvc ? <OptionPicker key={newSvc} service={newSvc} value={newOpts} onChange={setNewOpts} /> : null}
          <Button title="Add service" kind="line" onPress={addService} />
        </Card>

        </>) : null}
        {listings.map((l) => <ListingEditor key={l.id + l.hourly_rate + (l.bio ?? "")} l={l} status={p.status} canRemove={listings.length > 1} onChanged={() => loadListings(uid)} />)}
      </View>

      <Section t="My weekly hours"><HoursEditor uid={uid} /></Section>

      <Section t="Days off"><TimeOffEditor uid={uid} /></Section>

      </>) : null}

      {tab === "settings" ? (<>
      <Text style={{ fontSize: 32, fontWeight: "800", color: CG.dark, marginBottom: 6 }}>Settings</Text>
      {msg ? <Text style={{ color: C.green, fontWeight: "600", marginBottom: 10 }}>{msg}</Text> : null}
      <Err text={err} />
      <Section t="Profile">
        <MediaEditor />
        <View style={{ height: 12 }} />
        <Card>
          <Field label="Name customers see" value={name} onChangeText={setName} />
          <Field label="Free cancellation window (hours before a job)" value={cancelHours} onChangeText={setCancelHours} keyboardType="number-pad" />
          <Text style={{ fontWeight: "700", color: C.text, marginBottom: 6 }}>Booking notice: how far ahead families must book</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 6 }}>
            {[1, 2, 4, 6, 12, 24, 48, 72].map((h) => (
              <Pressable key={h} onPress={() => setNotice(String(h))} style={{ borderRadius: 999, borderWidth: 1, borderColor: notice === String(h) ? C.green : C.border, backgroundColor: notice === String(h) ? C.green : "#fff", paddingHorizontal: 14, paddingVertical: 9, marginRight: 8, marginBottom: 8 }}>
                <Text style={{ color: notice === String(h) ? "#fff" : C.text, fontWeight: "600" }}>{h >= 24 ? `${h / 24} day${h > 24 ? "s" : ""}` : `${h} hr`}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={{ color: C.muted, marginBottom: 10 }}>Each service can use its own notice in its settings below.</Text>
          <Text style={{ fontWeight: "700", color: C.text, marginBottom: 6 }}>Languages I speak</Text>
          <LanguageChips value={langs} onChange={setLangs} />
          <Button title="Save profile" onPress={saveProfile} busy={busy === "prof"} />
          <View style={{ height: 14 }} />
          <Field label="Your ZIP code (customers are matched by distance)" value={zip} onChangeText={(v) => setZip(v.replace(/\D/g, "").slice(0, 5))} keyboardType="number-pad" maxLength={5} />
          <Button title="Save ZIP" kind="line" onPress={saveZip} />
        </Card>
      </Section>

      <Section t="Trust">
        <Card>
          <Text style={{ fontWeight: "700", color: C.text }}>Background check</Text>
          <Text style={{ color: C.muted, marginVertical: 6 }}>Families see a “Background checked” badge once you clear.</Text>
          {bs === "not_started" ? (<>
            <Text style={{ color: C.text, fontWeight: "600", marginBottom: 6 }}>State where you will work</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {US_STATES.map((s2) => <Pressable key={s2} onPress={() => setBgState(s2)} style={{ paddingHorizontal: 12, paddingVertical: 8, marginRight: 6, borderRadius: 10, borderWidth: 1, borderColor: bgState === s2 ? C.green : C.border, backgroundColor: bgState === s2 ? C.green : "#fff" }}><Text style={{ color: bgState === s2 ? "#fff" : C.text, fontWeight: "600" }}>{s2}</Text></Pressable>)}
            </ScrollView>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 12 }}>
              <Switch value={bgConsent} onValueChange={setBgConsent} trackColor={{ true: C.green }} />
              <Text style={{ flex: 1, color: C.text }}>I agree that Nurtche may order a background check through Checkr. Checkr will email me a private link to enter my details and give my consent. Nurtche never sees my Social Security number.</Text>
            </View>
            <Text style={{ color: C.muted, marginBottom: 8 }}>{p.bg_fee_waived ? "Your fee is waived. You need a cleared check to accept bookings." : "$19.99 one time, then $3.99 a month starting next month. You need a cleared check to accept bookings."}</Text>
            <Button title={p.bg_fee_waived ? "Start my free check" : "Pay $19.99 and start my check"} onPress={startCheck} busy={busy === "bg"} disabled={!bgState || !bgConsent} />
          </>) : null}
          {bs === "invitation_sent" ? <View><Text style={{ color: C.amberText, fontWeight: "600", marginBottom: 8 }}>One step left. Finish Checkr's short form to start your check. We also emailed you the link.</Text><Button title="Continue my background check" onPress={openCheck} busy={busy === "bglink"} /></View> : null}
          {bs === "pending" ? <Text style={{ color: C.amberText, fontWeight: "600" }}>In progress. Checkr is working on your report.</Text> : null}
          {bs === "review" ? <Text style={{ color: C.amberText, fontWeight: "600" }}>Under review. Our team will contact you if we need anything.</Text> : null}
          {bs === "not_eligible" ? <Text style={{ color: C.amberText, fontWeight: "600" }}>We could not add the Background checked badge. Check your email from Checkr for details.</Text> : null}
          {bs === "clear" ? <Text style={{ color: C.green, fontWeight: "600" }}>✓ Cleared. Your profile shows the Background checked badge.</Text> : null}
        </Card>
      </Section>
      </>) : null}
    </ScrollView>
    </View>
  );
}
