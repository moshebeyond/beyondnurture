import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { supabase, SERVICES, Service } from "../../lib/supabase";
import { C, SERIF } from "../../lib/theme";
import { Chip } from "../../components/ui";
import { SelectField, WhenField, Label } from "../../components/Pickers";
import { CATEGORY_ASK, SERVICE_CATEGORIES, presetsFor, OptCategory } from "../../lib/options";
import { hasCount, countLabel, countNoun, ratePerHour, usdRate } from "../../lib/headcount";
import { Ionicons } from "@expo/vector-icons";
import LanguageChips from "../../components/LanguageChips";
import { reliability, cancelRate } from "../../lib/reliability";

const CARDS: { key: Service; art: number; name: string; icon: React.ComponentProps<typeof Ionicons>["name"] }[] = [
  { key: "senior", art: require("../../assets/art-elderly.webp"), name: "Senior Assistance", icon: "heart-outline" },
  { key: "child", art: require("../../assets/art-child.webp"), name: "Babysitting", icon: "person-outline" },
  { key: "pet", art: require("../../assets/art-pet.webp"), name: "Pet Sitting", icon: "paw-outline" },
  { key: "house", art: require("../../assets/art-house.webp"), name: "Housekeeping", icon: "home-outline" },
];
type Row = { id: string; listing_id: string; service: Service; hourly_rate: number; bio: string | null; travel_radius_miles: number | null; min_hours: number; max_count: number | null; extra_rate: number; included_count: number; provider: { id: string; display_name: string; city: string | null; photo_url: string | null; background_cleared: boolean | null; status: string; lat: number | null; lng: number | null; travel_radius_miles: number | null; cancel_hours: number | null; languages?: string[] | null; agency_id?: string | null } };
const miles = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const R = 3958.8, rad = (d: number) => (d * Math.PI) / 180;
  const x = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};
type Stats = { provider_id: string; review_count: number | null; avg_rating: number | null; accepted_count: number | null; caregiver_cancels: number | null; response_rate: number | null; avg_response_minutes: number | null };
type Win = { provider_id: string; listing_id: string | null; weekday: number; start_time: string; end_time: string };
const replyTime = (min: number) => (min < 60 ? `${Math.max(min, 1)} min` : Math.round(min / 60) < 24 ? `${Math.round(min / 60)} hr` : "over a day");
const HOURS = [{ value: "", label: "Any" }, ...[1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 10, 12].map((h) => ({ value: String(h), label: `${h} ${h === 1 ? "hour" : "hours"}` }))];
const COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ value: String(n), label: String(n) }));

export default function FindCare() {
  const router = useRouter();
  const { width: winW, height: winH } = useWindowDimensions();
  const wide = winW >= 700 && winW > winH; // tablet on its side: four cards in one row
  const big = winW >= 600;
  const [rows, setRows] = useState<Row[]>([]);
  const [stats, setStats] = useState<Record<string, Stats>>({});
  const [windows, setWindows] = useState<Record<string, Win[]>>({});
  const [service, setService] = useState<Service | null>(null);
  const [zip, setZip] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [until, setUntil] = useState("");
  const [hrs, setHrs] = useState("");
  const [cnt, setCnt] = useState("1");
  const [langF, setLangF] = useState<string[]>([]);
  const [optsBy, setOptsBy] = useState<Record<string, { category: string; label: string }[]>>({});
  const [picks, setPicks] = useState<Record<string, string[]>>({});
  useEffect(() => { setPicks({}); }, [service]);
  const [here, setHere] = useState<{ zip: string; lat: number; lng: number } | null>(null);
  const [zipBad, setZipBad] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [chatBusy, setChatBusy] = useState("");

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("provider_listings")
      .select("id, service, hourly_rate, bio, travel_radius_miles, min_hours, max_count, extra_rate, included_count, provider:provider_profiles!provider_id(id, display_name, city, photo_url, background_cleared, status, lat, lng, travel_radius_miles, cancel_hours, languages, agency_id)")
      .order("hourly_rate");
    if (err) { setError("We couldn't load caregivers. Pull down to try again."); setLoading(false); return; }
    setError("");
    const list = ((data ?? []) as unknown as (Omit<Row, "listing_id"> & { provider: Row["provider"] | null })[])
      .filter((r) => r.provider && r.provider.status === "approved" && (!!r.provider.photo_url || !!r.provider.agency_id || r.provider.id.startsWith("00000000-0000-4000-8000-")))
      .map((r) => ({ ...r, min_hours: Number(r.min_hours), extra_rate: Number(r.extra_rate ?? 0), included_count: Number(r.included_count ?? 1), listing_id: r.id, provider: r.provider! })) as Row[];
    setRows(list);
    if (list.length) {
      const { data: lo } = await supabase.from("listing_options").select("listing_id, category, label").in("listing_id", list.map((r) => r.listing_id));
      const by: Record<string, { category: string; label: string }[]> = {};
      for (const o of (lo ?? []) as { listing_id: string; category: string; label: string }[]) (by[o.listing_id] ??= []).push({ category: o.category, label: o.label });
      setOptsBy(by);
    }
    const ids = Array.from(new Set(list.map((r) => r.provider.id)));
    if (ids.length) {
      const { data: st } = await supabase.from("provider_stats").select("provider_id, review_count, avg_rating, accepted_count, caregiver_cancels, response_rate, avg_response_minutes").in("provider_id", ids);
      const m: Record<string, Stats> = {};
      (st ?? []).forEach((x) => { m[x.provider_id] = x as Stats; });
      setStats(m);
      const { data: av } = await supabase.from("provider_availability").select("provider_id, listing_id, weekday, start_time, end_time").in("provider_id", ids);
      const w: Record<string, Win[]> = {};
      (av ?? []).forEach((x) => { (w[x.provider_id] ||= []).push(x as Win); });
      setWindows(w);
    }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  // Prefill with the customer's saved ZIP, like the website.
  useEffect(() => {
    (async () => {
      const { data: ses } = await supabase.auth.getSession();
      const uid = ses.session?.user.id;
      if (!uid) return;
      const [{ data: addrs }, { data: up }] = await Promise.all([
        supabase.from("seeker_addresses").select("zip, is_default").eq("user_id", uid).order("created_at"),
        supabase.from("user_private").select("zip").eq("id", uid).maybeSingle(),
      ]);
      const l = (addrs ?? []) as { zip: string | null; is_default: boolean }[];
      const pick = l.find((a) => a.is_default) ?? l[0];
      const z = String(pick?.zip ?? up?.zip ?? "").trim().slice(0, 5);
      if (/^\d{5}$/.test(z)) setZip((c) => c || z);
    })();
  }, []);
  useEffect(() => {
    const z = zip.trim();
    setZipBad(false);
    if (!/^\d{5}$/.test(z)) { setHere(null); return; }
    let live = true;
    fetch(`https://nurtche.com/api/zip?zip=${z}`).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!live) return;
      setZipBad(!j); setHere(j ? { zip: z, lat: j.lat, lng: j.lng } : null);
    }).catch(() => live && setHere(null));
    return () => { live = false; };
  }, [zip]);

  const n = Number(cnt);
  const shown = useMemo(() => {
    if (!here || !service) return [];
    return rows
      .filter((r) => {
        const p = r.provider;
        if (r.service !== service || p.lat == null || p.lng == null) return false;
        if (miles(here.lat, here.lng, p.lat, p.lng) > Number(r.travel_radius_miles ?? p.travel_radius_miles ?? 10)) return false;
        if (hrs && Number(r.min_hours) > Number(hrs)) return false;
        if (langF.length && !langF.some((l) => (p.languages ?? []).includes(l))) return false;
        for (const [cat, labels] of Object.entries(picks)) {
          if (labels.length && !(optsBy[r.listing_id] ?? []).some((o) => o.category === cat && labels.includes(o.label))) return false;
        }
        if (hasCount(r.service) && r.max_count != null && n > r.max_count) return false;
        if (date) {
          const mine = windows[p.id] ?? [];
          const own = mine.filter((x) => x.listing_id === r.listing_id);
          const wins = own.length ? own : mine.filter((x) => !x.listing_id);
          if (wins.length) {
            const dow = new Date(`${date}T00:00:00`).getDay();
            const day = wins.filter((x) => x.weekday === dow);
            if (!day.length) return false;
            if (time && !day.some((x) => x.start_time.slice(0, 5) <= time && (until ? until <= x.end_time.slice(0, 5) : time < x.end_time.slice(0, 5)))) return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const f = (r: Row) => (cancelRate(stats[r.provider.id]?.accepted_count, stats[r.provider.id]?.caregiver_cancels) >= 0.2 ? 1 : 0);
        return f(a) - f(b);
      });
  }, [rows, stats, windows, service, here, hrs, n, date, time, until, picks, optsBy, langF]);

  async function startChat(providerId: string) {
    setChatBusy(providerId); setError("");
    const { data: s } = await supabase.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) { setChatBusy(""); return; }
    const { data: existing } = await supabase.from("conversations").select("id").eq("customer_id", uid).eq("provider_id", providerId).maybeSingle();
    let cid = existing?.id as string | undefined;
    if (!cid) {
      const { data: created, error: err } = await supabase.from("conversations").insert({ customer_id: uid, provider_id: providerId }).select("id").single();
      if (err || !created) { setChatBusy(""); return setError(err?.message?.startsWith("blocked") ? "You can't message this caregiver." : "Only customer accounts can message caregivers."); }
      cid = created.id;
    }
    setChatBusy("");
    router.push({ pathname: "/thread/[id]", params: { id: cid! } });
  }
  const clearFilters = () => { setZip(""); setDate(""); setTime(""); setUntil(""); setHrs(""); setCnt("1"); setPicks({}); setLangF([]); };
  const open = (r: Row, extra?: Record<string, string>) => router.push({ pathname: "/provider/[id]", params: { id: r.provider.id, listing: r.listing_id, ...(n > 1 ? { count: String(n) } : {}), ...extra } });

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {service === null ? (
        <View style={{ flex: 1, padding: big ? 24 : 14, paddingTop: 4, maxWidth: 1400, width: "100%", alignSelf: "center" }}>
          <Text style={{ fontFamily: SERIF, fontSize: big ? 36 : 26, lineHeight: big ? 42 : 31, color: C.green, textAlign: "center", marginBottom: big ? 18 : 12 }}>Choose the service you need now</Text>
          <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignContent: "stretch" }}>
            {CARDS.map((c) => (
              <Pressable key={c.key} onPress={() => setService(c.key)} accessibilityLabel={`Find caregivers for ${c.name}`} style={{ width: wide ? "24%" : "48.5%", height: wide ? "100%" : "48.5%", borderRadius: 24, borderWidth: 2, borderColor: "rgba(255,155,107,0.6)", backgroundColor: "#fff", padding: 8, shadowColor: "#8A3C14", shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 }}>
                <View style={{ flex: 1, borderRadius: 16, backgroundColor: C.bg, alignItems: "center", justifyContent: "center", padding: 6 }}>
                  <Image source={c.art} style={{ width: "100%", height: "100%" }} contentFit="contain" />
                </View>
                <View style={{ alignItems: "center", marginTop: big ? -28 : -22 }}>
                  <View style={{ width: big ? 56 : 44, height: big ? 56 : 44, borderRadius: 28, borderWidth: 3, borderColor: "#fff", backgroundColor: "#F6E3D8", alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name={c.icon} size={big ? 28 : 22} color={C.green} />
                  </View>
                  <Text style={{ fontFamily: SERIF, fontSize: big ? 26 : 17, color: C.green, marginTop: 2 }}>{c.name}</Text>
                </View>
                <View style={{ marginTop: 6, backgroundColor: "#E0662F", borderRadius: 999, paddingVertical: big ? 14 : 10, alignItems: "center" }}><Text style={{ color: "#fff", fontWeight: "700", fontSize: big ? 19 : 15 }}>Choose →</Text></View>
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.green} />} contentContainerStyle={{ padding: big ? 24 : 16, paddingBottom: 40, maxWidth: 1100, width: "100%", alignSelf: "center" }}>
          <Text style={{ fontSize: big ? 38 : 32, fontWeight: "800", color: C.text, marginTop: 4, marginBottom: 14 }}>Find care</Text>
          {(() => {
            const c = CARDS.find((x) => x.key === service)!;
            return (
              <View style={{ borderRadius: 18, borderWidth: 2, borderColor: C.green, backgroundColor: C.greenSoft, padding: 8, alignItems: "center", maxWidth: 520, width: "100%", alignSelf: big ? "flex-start" : "stretch" }}>
                <View style={{ height: big ? 170 : 140, width: "100%", borderRadius: 12, backgroundColor: C.bg, alignItems: "center", justifyContent: "center", padding: 8 }}>
                  <Image source={c.art} style={{ width: "100%", height: "100%" }} contentFit="contain" />
                </View>
                <Text style={{ fontWeight: "800", fontSize: 20, color: C.text, marginVertical: 10 }}>{SERVICES[c.key]}</Text>
              </View>
            );
          })()}
          <Pressable onPress={() => setService(null)} style={{ alignSelf: "flex-start", marginTop: 12, borderRadius: 999, borderWidth: 1, borderColor: C.green, paddingHorizontal: 18, paddingVertical: 11 }}>
            <Text style={{ color: C.green, fontWeight: "700", fontSize: 16 }}>← All services</Text>
          </Pressable>

          <View style={{ marginTop: 16, borderRadius: 18, borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", padding: 16 }}>
            <View style={{ marginBottom: 12 }}>
              <Label>ZIP code</Label>
              <TextInput value={zip} onChangeText={(t) => setZip(t.replace(/\D/g, "").slice(0, 5))} keyboardType="number-pad" maxLength={5} placeholder="ZIP code" placeholderTextColor="#8A978D" style={{ borderWidth: 1, borderColor: C.border, borderRadius: 12, backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.text }} />
            </View>
            <WhenField date={date} time={time} until={until} onChange={(d, t, u) => { setDate(d); setTime(t); setUntil(u); }} />
            <SelectField label="Hours needed" value={hrs} options={HOURS} onChange={setHrs} />
            {service && hasCount(service) ? <SelectField label={countLabel(service)} value={cnt} options={COUNTS} onChange={setCnt} /> : null}
            <Label>Language</Label>
            <LanguageChips value={langF} onChange={setLangF} />
            <Pressable onPress={clearFilters} style={{ borderRadius: 999, borderWidth: 1, borderColor: C.border, paddingVertical: 12, alignItems: "center" }}><Text style={{ fontWeight: "700", color: C.text }}>Clear filters</Text></Pressable>
          </View>

          {service && (SERVICE_CATEGORIES[service] ?? []).length > 0 ? (
            <View style={{ marginTop: 12, borderRadius: 18, borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", padding: 16 }}>
              {(SERVICE_CATEGORIES[service] ?? []).map((cat: OptCategory, i) => {
                const seen = new Set<string>(presetsFor(cat, service));
                for (const r of rows) if (r.service === service) for (const o of optsBy[r.listing_id] ?? []) if (o.category === cat) seen.add(o.label);
                const mine = picks[cat] ?? [];
                return (
                  <View key={cat} style={{ marginTop: i ? 14 : 0 }}>
                    <Text style={{ fontWeight: "700", color: C.text }}>{CATEGORY_ASK[cat]} <Text style={{ fontWeight: "400", color: C.muted }}>(pick any)</Text></Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 8 }}>
                      {[...seen].map((l) => {
                        const on = mine.includes(l);
                        return (
                          <Pressable key={l} onPress={() => setPicks((pk) => ({ ...pk, [cat]: on ? mine.filter((x) => x !== l) : [...mine, l] }))} style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? C.green : C.border, backgroundColor: on ? C.green : "#fff", paddingHorizontal: 14, paddingVertical: 9, marginRight: 8, marginBottom: 8 }}>
                            <Text style={{ color: on ? "#fff" : C.text, fontWeight: "600" }}>{l}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}

          {zipBad ? <Text style={{ color: C.red, marginTop: 18 }}>We couldn&apos;t find that ZIP code. Please check it.</Text> : null}
          {error ? <Text style={{ color: C.red, marginTop: 18 }}>{error}</Text> : null}
          {!/^\d{5}$/.test(zip.trim()) ? (
            <View style={{ marginTop: 20, borderRadius: 18, borderWidth: 1, borderStyle: "dashed", borderColor: C.border, padding: 28 }}><Text style={{ color: C.muted, textAlign: "center", fontSize: 16 }}>Enter your 5-digit ZIP code above to find care near you.</Text></View>
          ) : null}
          {loading && /^\d{5}$/.test(zip.trim()) ? <ActivityIndicator style={{ marginTop: 24 }} color={C.green} /> : null}
          {!loading && !error && here && shown.length === 0 ? (
            <View style={{ marginTop: 20, borderRadius: 18, borderWidth: 1, borderStyle: "dashed", borderColor: C.border, padding: 28 }}>
              <Text style={{ color: C.muted, textAlign: "center", fontSize: 16 }}>No caregivers cover that ZIP code yet. Try another day or time, or <Text onPress={() => Linking.openURL("https://nurtche.com/become-caregiver")} style={{ textDecorationLine: "underline" }}>apply as a caregiver</Text>.</Text>
            </View>
          ) : null}

          <View style={{ marginTop: 18, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
            {shown.map((r) => {
              const st = stats[r.provider.id];
              const rel = reliability(st?.accepted_count, st?.caregiver_cancels);
              const bits: string[] = [];
              if (st?.avg_response_minutes != null) bits.push(`Replies in about ${replyTime(st.avg_response_minutes)}`);
              if (st?.response_rate != null) bits.push(`Answers ${st.response_rate}% of requests`);
              const multi = hasCount(r.service) && n > 1;
              return (
                <Pressable key={r.listing_id} onPress={() => open(r)} style={{ width: wide || winW >= 900 ? "49%" : "100%", borderRadius: 20, borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", padding: 16, marginBottom: 14 }}>
                  <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                    {r.provider.photo_url ? (
                      <Image source={{ uri: r.provider.photo_url }} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.greenSoft }} contentFit="cover" />
                    ) : (
                      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: "#E0662F", alignItems: "center", justifyContent: "center" }}><Text style={{ color: "#fff", fontSize: 22, fontWeight: "700" }}>{r.provider.display_name.charAt(0).toUpperCase()}</Text></View>
                    )}
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 8 }}>
                        <Text style={{ fontSize: 20, fontWeight: "800", color: C.text }}>{r.provider.display_name}</Text>
                        {st?.avg_rating != null && Number(st.review_count) > 0 ? (
                          <Text style={{ fontSize: 14, fontWeight: "600", color: C.text, textDecorationLine: "underline" }}><Text style={{ color: "#E0A21F" }}>★</Text> {Number(st.avg_rating)} ({st.review_count})</Text>
                        ) : <Text style={{ fontSize: 14, fontWeight: "600", color: C.muted }}>New</Text>}
                      </View>
                      <Text style={{ fontSize: 15, fontWeight: "700", color: C.text, marginTop: 2 }}>{SERVICES[r.service]}{r.provider.city ? ` · ${r.provider.city}` : ""}</Text>
                    </View>
                  </View>
                  {bits.length ? <Text style={{ marginTop: 10, color: C.green, fontWeight: "700", fontSize: 14 }}>{bits.join(" · ")}</Text> : null}
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                    {r.provider.background_cleared ? <Chip text="✓ Background checked" bg="#E6EEF7" color="#1F4F82" /> : null}
                    {rel ? <Chip text={`${rel.tone === "good" ? "✓ " : ""}${rel.text}`} bg={rel.tone === "good" ? "#DDF1E6" : C.amberBg} color={rel.tone === "good" ? "#0B5F4D" : C.amberText} /> : null}
                  </View>
                  {hasCount(r.service) && r.max_count != null ? <Text style={{ color: C.muted, marginTop: 6 }}>Takes up to {r.max_count} {countNoun(r.service, r.max_count)} at a time</Text> : null}
                  <Text style={{ color: C.muted, marginTop: 4 }}>Travels up to {r.travel_radius_miles ?? r.provider.travel_radius_miles ?? 10} mi · Free cancel {r.provider.cancel_hours ?? 5} hr{Number(r.min_hours) > 1 ? ` · ${Number(r.min_hours)} hr minimum` : ""}</Text>
                  {r.bio ? <Text numberOfLines={3} style={{ color: C.text, fontSize: 16, marginTop: 8 }}>{r.bio}</Text> : null}
                  <Pressable onPress={() => open(r, { report: "1" })} style={{ alignSelf: "flex-end", marginTop: 8 }}><Text style={{ color: C.muted, fontSize: 12, fontWeight: "600", textDecorationLine: "underline" }}>Report</Text></Pressable>
                  <View style={{ marginTop: 10, paddingTop: 12, borderTopWidth: 1, borderColor: "#EEF0E6" }}>
                    <Text style={{ fontSize: 22, fontWeight: "800", color: C.text }}>{usdRate(multi ? ratePerHour(r.hourly_rate, r.extra_rate, n, r.included_count) : Number(r.hourly_rate))}<Text style={{ fontSize: 16, fontWeight: "600", color: C.muted }}>/hr{multi ? ` for ${n} ${countNoun(r.service, n)}` : ""}</Text></Text>
                    {hasCount(r.service) && Number(r.extra_rate) > 0 ? <Text style={{ color: C.muted, marginTop: 2 }}>Includes {r.included_count} {countNoun(r.service, r.included_count)}, +{usdRate(Number(r.extra_rate))}/hr for each additional</Text> : null}
                    <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                      <Pressable onPress={() => startChat(r.provider.id)} disabled={chatBusy === r.provider.id} style={{ flex: 1, borderRadius: 999, borderWidth: 1, borderColor: C.green, paddingVertical: 13, alignItems: "center" }}><Text style={{ color: C.green, fontWeight: "700", fontSize: 16 }}>Message</Text></Pressable>
                      <Pressable onPress={() => open(r)} style={{ flex: 1, borderRadius: 999, backgroundColor: C.green, paddingVertical: 13, alignItems: "center" }}><Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>View &amp; book</Text></Pressable>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}
