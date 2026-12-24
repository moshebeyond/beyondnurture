import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { supabase, SERVICES, Service } from "../../lib/supabase";
import { C, SERIF } from "../../lib/theme";
import { Card, Chip, Empty, Field } from "../../components/ui";
import { Ionicons } from "@expo/vector-icons";
import { reliability, cancelRate } from "../../lib/reliability";

const CARDS: { key: Service; art: number; name: string; icon: React.ComponentProps<typeof Ionicons>["name"] }[] = [
  { key: "senior", art: require("../../assets/art-elderly.webp"), name: "Senior Assistance", icon: "heart-outline" },
  { key: "child", art: require("../../assets/art-child.webp"), name: "Babysitting", icon: "person-outline" },
  { key: "pet", art: require("../../assets/art-pet.webp"), name: "Pet Sitting", icon: "paw-outline" },
  { key: "house", art: require("../../assets/art-house.webp"), name: "Housekeeping", icon: "home-outline" },
];
type Row = { id: string; listing_id: string; service: Service; hourly_rate: number; bio: string | null; travel_radius_miles: number | null; provider: { id: string; display_name: string; city: string | null; photo_url: string | null; background_cleared: boolean | null; status: string; lat: number | null; lng: number | null; travel_radius_miles: number | null } };
const miles = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const R = 3958.8, rad = (d: number) => (d * Math.PI) / 180;
  const x = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};
type Stats = { provider_id: string; review_count: number | null; avg_rating: number | null; accepted_count: number | null; caregiver_cancels: number | null };

export default function FindCare() {
  const router = useRouter();
  const { width: winW, height: winH } = useWindowDimensions();
  const wide = winW >= 700 && winW > winH; // tablet on its side: four cards in one row
  const big = winW >= 600;
  const [rows, setRows] = useState<Row[]>([]);
  const [stats, setStats] = useState<Record<string, Stats>>({});
  const [service, setService] = useState<Service | null>(null);
  const [zip, setZip] = useState("");
  const [here, setHere] = useState<{ zip: string; lat: number; lng: number } | null>(null);
  const [zipBad, setZipBad] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("provider_listings")
      .select("id, service, hourly_rate, bio, travel_radius_miles, provider:provider_profiles!provider_id(id, display_name, city, photo_url, background_cleared, status, lat, lng, travel_radius_miles)")
      .order("hourly_rate");
    if (err) { setError("We couldn't load caregivers. Pull down to try again."); setLoading(false); return; }
    setError("");
    const list = ((data ?? []) as unknown as (Omit<Row, "listing_id"> & { provider: Row["provider"] | null })[])
      .filter((r) => r.provider && r.provider.status === "approved" && (!!r.provider.photo_url || r.provider.id.startsWith("00000000-0000-4000-8000-")))
      .map((r) => ({ ...r, listing_id: r.id, provider: r.provider! })) as Row[];
    setRows(list);
    const ids = Array.from(new Set(list.map((r) => r.provider.id)));
    if (ids.length) {
      const { data: st } = await supabase.from("provider_stats").select("provider_id, review_count, avg_rating, accepted_count, caregiver_cancels").in("provider_id", ids);
      const m: Record<string, Stats> = {};
      (st ?? []).forEach((x) => { m[x.provider_id] = x as Stats; });
      setStats(m);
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

  const shown = useMemo(() => {
    if (!here) return [];
    return rows
      .filter((r) => r.service === service && r.provider.lat != null && r.provider.lng != null
        && miles(here.lat, here.lng, r.provider.lat, r.provider.lng) <= Number(r.travel_radius_miles ?? r.provider.travel_radius_miles ?? 10))
      .sort((a, b) => {
        const f = (r: Row) => (cancelRate(stats[r.provider.id]?.accepted_count, stats[r.provider.id]?.caregiver_cancels) >= 0.2 ? 1 : 0);
        return f(a) - f(b);
      });
  }, [rows, stats, service, here]);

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
      ) : (<>
      <View style={{ padding: 16, paddingBottom: 4 }}>
        <Pressable onPress={() => setService(null)} style={{ marginBottom: 10 }}><Text style={{ color: C.green, fontWeight: "700" }}>← All services</Text></Pressable>
        <Field label="Where do you need care?" placeholder="ZIP code" value={zip} onChangeText={(t) => setZip(t.replace(/\D/g, "").slice(0, 5))} keyboardType="number-pad" maxLength={5} />
        {zipBad ? <Text style={{ color: C.red, marginBottom: 8 }}>We couldn't find that ZIP code.</Text> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {CARDS.map((c) => (
            <Pressable key={c.key} onPress={() => setService(c.key)} style={{ marginRight: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: service === c.key ? C.green : "#fff", borderWidth: 1, borderColor: service === c.key ? C.green : C.border }}>
              <Text style={{ color: service === c.key ? "#fff" : C.text, fontWeight: "600" }}>{c.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      {error ? <Text style={{ color: C.red, padding: 16 }}>{error}</Text> : null}
      <FlatList
        data={shown}
        keyExtractor={(r) => r.listing_id}
        contentContainerStyle={{ padding: 16 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.green} />}
        ListEmptyComponent={loading ? undefined : <Empty text={here ? "No caregivers serve that ZIP code yet. Try another service or ZIP." : "Enter your ZIP code to see caregivers who come to you."} />}
        renderItem={({ item: r }) => {
          const st = stats[r.provider.id];
          const rel = reliability(st?.accepted_count, st?.caregiver_cancels);
          return (
            <Pressable onPress={() => router.push({ pathname: "/provider/[id]", params: { id: r.provider.id, listing: r.listing_id } })}>
              <Card>
                <View style={{ flexDirection: "row" }}>
                  <Image source={r.provider.photo_url ? { uri: r.provider.photo_url } : undefined} style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.greenSoft }} contentFit="cover" />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ fontSize: 17, fontWeight: "700", color: C.text }}>{r.provider.display_name}</Text>
                    <Text style={{ color: C.muted }}>{SERVICES[r.service]}{r.provider.city ? ` · ${r.provider.city}` : ""}</Text>
                    <Text style={{ color: C.text, marginTop: 2 }}>{st?.review_count ? `★ ${Number(st.avg_rating).toFixed(1)} (${st.review_count})` : "New caregiver"}</Text>
                  </View>
                  <Text style={{ fontWeight: "800", color: C.green, fontSize: 17 }}>${Number(r.hourly_rate).toFixed(0)}/hr</Text>
                </View>
                {r.bio ? <Text numberOfLines={2} style={{ color: C.muted, marginTop: 10 }}>{r.bio}</Text> : null}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                  {r.provider.background_cleared ? <Chip text="✓ Background checked" /> : null}
                  {rel ? <Chip text={rel.text} bg={rel.tone === "good" ? C.greenSoft : C.amberBg} color={rel.tone === "good" ? C.greenDark : C.amberText} /> : null}
                </View>
              </Card>
            </Pressable>
          );
        }}
      />
      </>)}
    </View>
  );
}
