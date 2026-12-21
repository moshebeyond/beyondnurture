import { useCallback, useState } from "react";
import { Alert, FlatList, RefreshControl, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { supabase, SERVICES, Service } from "../../lib/supabase";
import { callApi } from "../../lib/api";
import { C, money } from "../../lib/theme";
import { Button, Card, Chip, Empty } from "../../components/ui";

type B = { id: string; customer_id: string; provider_id: string; starts_at: string; hours: number; notes: string | null; cancel_hours: number | null; status: "requested" | "confirmed" | "completed" | "cancelled"; amount_cents: number | null; payment_status: string | null; service: Service | null; provider: { display_name: string } | null; customer: { full_name: string } | null };
const LABEL = { requested: "Waiting for caregiver", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled" } as const;
const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function Bookings() {
  const [uid, setUid] = useState("");
  const [rows, setRows] = useState<B[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    const { data: s } = await supabase.auth.getSession();
    const me = s.session?.user.id;
    if (!me) return;
    setUid(me);
    const { data } = await supabase
      .from("bookings")
      .select("id, customer_id, provider_id, starts_at, hours, notes, cancel_hours, status, amount_cents, payment_status, service, provider:provider_profiles!provider_id(display_name), customer:profiles!customer_id(full_name)")
      .or(`customer_id.eq.${me},provider_id.eq.${me}`)
      .order("starts_at", { ascending: false });
    setRows((data ?? []) as unknown as B[]);
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function act(id: string, action: "accept" | "cancel" | "complete") {
    setBusyId(id);
    const r = await callApi(`/api/bookings/${id}/${action}`);
    setBusyId("");
    if (!r.ok) Alert.alert("Couldn't do that", r.data.error ?? "Please try again.");
    callApi("/api/notifications/flush");
    load();
  }
  async function decline(id: string) {
    setBusyId(id);
    await supabase.from("bookings").update({ status: "cancelled" }).eq("id", id);
    setBusyId(""); callApi("/api/notifications/flush"); load();
  }
  const sure = (title: string, msg: string, go: () => void) => Alert.alert(title, msg, [{ text: "Not now", style: "cancel" }, { text: "Yes", style: "destructive", onPress: go }]);

  const upcoming = rows.filter((b) => b.status === "requested" || b.status === "confirmed").sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const past = rows.filter((b) => b.status === "completed" || b.status === "cancelled");
  const data = [...upcoming, ...past];

  return (
    <FlatList
      style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16 }} data={data} keyExtractor={(b) => b.id}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.green} />}
      ListEmptyComponent={loading ? undefined : <Empty text="No bookings yet. Find a caregiver and send a request." />}
      renderItem={({ item: b }) => {
        const mineAsCaregiver = b.provider_id === uid;
        const start = Date.parse(b.starts_at);
        const started = start <= Date.now();
        const cancelOpen = start - Date.now() > (b.cancel_hours ?? 5) * 3600_000;
        const busy = busyId === b.id;
        return (
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: "700", color: C.text }}>{mineAsCaregiver ? b.customer?.full_name ?? "Customer" : b.provider?.display_name ?? "Caregiver"}</Text>
                <Text style={{ color: C.muted }}>{b.service ? SERVICES[b.service] : "Care"} · {b.hours} hr{Number(b.hours) === 1 ? "" : "s"}</Text>
                <Text style={{ color: C.text, marginTop: 2 }}>{when(b.starts_at)}</Text>
              </View>
              <Chip text={LABEL[b.status]} bg={b.status === "requested" ? C.amberBg : C.greenSoft} color={b.status === "requested" ? C.amberText : C.greenDark} />
            </View>
            {b.amount_cents ? <Text style={{ color: C.muted, marginTop: 6 }}>{mineAsCaregiver ? "Booking total" : "Total"} {money(b.amount_cents)}</Text> : null}
            {b.notes ? <Text style={{ color: C.muted, marginTop: 4 }}>“{b.notes}”</Text> : null}
            <View style={{ gap: 8, marginTop: 12 }}>
              {mineAsCaregiver && b.status === "requested" ? (<>
                <Button title="Accept" onPress={() => act(b.id, "accept")} busy={busy} />
                <Button title="Decline" kind="line" onPress={() => sure("Decline this request?", "The customer will be told.", () => decline(b.id))} disabled={busy} />
              </>) : null}
              {mineAsCaregiver && b.status === "confirmed" ? <Button title="Cancel booking" kind="danger" onPress={() => sure("Cancel this booking?", "The customer will be refunded in full, and the cancellation will show on your public profile.", () => act(b.id, "cancel"))} disabled={busy} /> : null}
              {!mineAsCaregiver && b.status === "requested" ? <Button title="Cancel request" kind="line" onPress={() => sure("Cancel this request?", "You have not been charged.", () => decline(b.id))} disabled={busy} /> : null}
              {!mineAsCaregiver && b.status === "confirmed" ? (<>
                {started ? <Button title="Mark job complete" onPress={() => act(b.id, "complete")} busy={busy} /> : null}
                {cancelOpen ? <Button title="Cancel booking" kind="line" onPress={() => sure("Cancel this booking?", "You will be refunded.", () => act(b.id, "cancel"))} disabled={busy} /> : !started ? <Text style={{ color: C.muted }}>Cancellation closed: less than {b.cancel_hours ?? 5} hours to go.</Text> : null}
              </>) : null}
            </View>
          </Card>
        );
      }}
    />
  );
}
