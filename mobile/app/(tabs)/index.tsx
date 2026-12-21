import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { supabase, SERVICES, Service } from "../../lib/supabase";
import { C } from "../../lib/theme";
import { Card, Chip, Empty, Field } from "../../components/ui";
import { reliability, cancelRate } from "../../lib/reliability";

type Row = { id: string; listing_id: string; service: Service; hourly_rate: number; bio: string | null; provider: { id: string; display_name: string; city: string | null; photo_url: string | null; background_cleared: boolean | null; status: string } };
type Stats = { provider_id: string; review_count: number | null; avg_rating: number | null; accepted_count: number | null; caregiver_cancels: number | null };

export default function FindCare() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [stats, setStats] = useState<Record<string, Stats>>({});
  const [service, setService] = useState<Service | "all">("all");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("provider_listings")
      .select("id, service, hourly_rate, bio, provider:provider_profiles!provider_id(id, display_name, city, photo_url, background_cleared, status)")
      .order("hourly_rate");
    if (err) { setError("We couldn't load caregivers. Pull down to try again."); setLoading(false); return; }
    setError("");
    const list = ((data ?? []) as unknown as (Omit<Row, "listing_id"> & { provider: Row["provider"] | null })[])
      .filter((r) => r.provider && r.provider.status === "approved")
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

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows
      .filter((r) => (service === "all" || r.service === service) && (!t || `${r.provider.display_name} ${r.provider.city ?? ""}`.toLowerCase().includes(t)))
      .sort((a, b) => {
        const f = (r: Row) => (cancelRate(stats[r.provider.id]?.accepted_count, stats[r.provider.id]?.caregiver_cancels) >= 0.2 ? 1 : 0);
        return f(a) - f(b);
      });
  }, [rows, stats, service, q]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ padding: 16, paddingBottom: 4 }}>
        <Field placeholder="Search by name or city" value={q} onChangeText={setQ} autoCapitalize="none" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {(["all", ...Object.keys(SERVICES)] as (Service | "all")[]).map((k) => (
            <Pressable key={k} onPress={() => setService(k)} style={{ marginRight: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: service === k ? C.green : "#fff", borderWidth: 1, borderColor: service === k ? C.green : C.border }}>
              <Text style={{ color: service === k ? "#fff" : C.text, fontWeight: "600" }}>{k === "all" ? "All" : SERVICES[k]}</Text>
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
        ListEmptyComponent={loading ? undefined : <Empty text="No caregivers match yet. Try another service or clear the search." />}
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
    </View>
  );
}
