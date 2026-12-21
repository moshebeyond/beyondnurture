import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { supabase } from "../../lib/supabase";
import { C, ago } from "../../lib/theme";
import { Card, Empty } from "../../components/ui";

type N = { id: string; title: string; body: string | null; link: string | null; is_read: boolean; created_at: string };

export default function Alerts() {
  const router = useRouter();
  const [items, setItems] = useState<N[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    const { data } = await supabase.from("notifications").select("id, title, body, link, is_read, created_at").order("created_at", { ascending: false }).limit(50);
    setItems((data ?? []) as N[]); setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function open(n: N) {
    if (!n.is_read) { await supabase.from("notifications").update({ is_read: true }).eq("id", n.id); setItems((l) => l.map((x) => (x.id === n.id ? { ...x, is_read: true } : x))); }
    const l = n.link ?? "";
    if (l.includes("message")) router.push("/(tabs)/messages");
    else if (l.includes("booking") || l.includes("dashboard")) router.push("/(tabs)/bookings");
  }
  async function readAll() {
    await supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
    load();
  }
  return (
    <FlatList
      style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16 }} data={items} keyExtractor={(n) => n.id}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.green} />}
      ListHeaderComponent={items.some((n) => !n.is_read) ? <Pressable onPress={readAll}><Text style={{ color: C.green, fontWeight: "700", textAlign: "right", marginBottom: 10 }}>Mark all read</Text></Pressable> : undefined}
      ListEmptyComponent={loading ? undefined : <Empty text="You're all caught up. Booking requests, confirmations and messages show up here." />}
      renderItem={({ item: n }) => (
        <Pressable onPress={() => open(n)}>
          <Card style={n.is_read ? undefined : { borderColor: C.green, backgroundColor: "#F3FAF6" }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "700", color: C.text, flex: 1 }}>{n.title}</Text>
              <Text style={{ color: C.muted, fontSize: 12 }}>{ago(n.created_at)}</Text>
            </View>
            {n.body ? <Text style={{ color: C.muted, marginTop: 4 }}>{n.body}</Text> : null}
          </Card>
        </Pressable>
      )}
    />
  );
}
