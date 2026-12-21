import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { supabase } from "../../lib/supabase";
import { C, ago } from "../../lib/theme";
import { Card, Empty } from "../../components/ui";

type Row = { id: string; other: string; last: string | null; at: string | null };

export default function Messages() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data: s } = await supabase.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) return;
    const { data: convs } = await supabase.from("conversations").select("id, customer_id, provider_id");
    const list = convs ?? [];
    const ids = list.map((c) => c.id);
    const otherIds = list.map((c) => (c.customer_id === uid ? c.provider_id : c.customer_id));
    const names = new Map<string, string>();
    if (otherIds.length) {
      const { data: prov } = await supabase.from("provider_profiles").select("id, display_name").in("id", otherIds);
      (prov ?? []).forEach((p) => names.set(p.id, p.display_name));
      const { data: prof } = await supabase.from("profiles").select("id, full_name").in("id", otherIds);
      (prof ?? []).forEach((p) => { if (!names.has(p.id)) names.set(p.id, p.full_name); });
    }
    const lastBy = new Map<string, { body: string; created_at: string }>();
    if (ids.length) {
      const { data: msgs } = await supabase.from("messages").select("conversation_id, body, created_at").in("conversation_id", ids).order("created_at", { ascending: false }).limit(500);
      (msgs ?? []).forEach((m) => { if (!lastBy.has(m.conversation_id)) lastBy.set(m.conversation_id, m); });
    }
    const out: Row[] = list.map((c) => {
      const o = c.customer_id === uid ? c.provider_id : c.customer_id;
      const l = lastBy.get(c.id);
      return { id: c.id, other: names.get(o) ?? "Member", last: l?.body ?? null, at: l?.created_at ?? null };
    });
    out.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
    setRows(out); setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <FlatList
      style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16 }} data={rows} keyExtractor={(r) => r.id}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.green} />}
      ListEmptyComponent={loading ? undefined : <Empty text="No messages yet. Open a caregiver's profile and tap Send a message." />}
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push({ pathname: "/thread/[id]", params: { id: item.id } })}>
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "700", color: C.text, fontSize: 16 }}>{item.other}</Text>
              {item.at ? <Text style={{ color: C.muted, fontSize: 12 }}>{ago(item.at)}</Text> : null}
            </View>
            <Text numberOfLines={1} style={{ color: C.muted, marginTop: 4 }}>{item.last ?? "No messages yet"}</Text>
          </Card>
        </Pressable>
      )}
    />
  );
}
