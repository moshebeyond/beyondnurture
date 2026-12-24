import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { supabase } from "../lib/supabase";
import { callApi } from "../lib/api";
import { C } from "../lib/theme";
import { Button } from "./ui";

type Offer = { id: string; starts_at: string; hours: number; hourly_rate: number; notes: string | null; status: string; expires_at: string | null; customer: { full_name: string | null } | null };
const LABEL: Record<string, [string, string, string]> = {
  offered: ["Waiting for customer", "#FCEBCB", "#8A5A00"],
  accepted: ["Accepted", "#DDF1E6", "#0B5F4D"],
  declined: ["Declined", "#F6E3D8", "#8A3B12"],
  withdrawn: ["Withdrawn", "#EEF3EE", "#5B6B5F"],
  expired: ["Expired", "#EEF3EE", "#5B6B5F"],
};
const fmt = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });

// The private offers a caregiver has sent, with their current status.
export default function SentOffers({ uid }: { uid: string }) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    if (!uid) return;
    const { data } = await supabase.from("private_offers").select("id, starts_at, hours, hourly_rate, notes, status, expires_at, customer:profiles!customer_id(full_name)").eq("provider_id", uid).order("created_at", { ascending: false }).limit(20);
    setOffers((data ?? []) as unknown as Offer[]);
  }, [uid]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  if (!offers.length) return null;

  async function withdraw(id: string) {
    setBusy(id);
    await callApi("/api/offers", { action: "withdraw", id });
    setBusy("");
    void load();
  }
  return (
    <View>
      <Text style={{ fontSize: 13, fontWeight: "800", color: C.muted, letterSpacing: 1, textTransform: "uppercase", marginTop: 16, marginBottom: 8 }}>Your private offers</Text>
      {offers.map((o) => {
        const expired = o.status === "offered" && !!o.expires_at && new Date(o.expires_at).getTime() < Date.now();
        const [text, bg, fg] = LABEL[expired ? "expired" : o.status] ?? [o.status, "#EEF3EE", "#5B6B5F"];
        return (
          <View key={o.id} style={{ backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 10 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 17, fontWeight: "700", color: C.text, flex: 1, paddingRight: 8 }}>Offer to {o.customer?.full_name ?? "customer"}</Text>
              <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}><Text style={{ color: fg, fontWeight: "700", fontSize: 13 }}>{text}</Text></View>
            </View>
            <Text style={{ color: C.muted, marginTop: 4 }}>{fmt(o.starts_at)} · {o.hours} hr · ${Number(o.hourly_rate)}/hr · total ${(Number(o.hourly_rate) * Number(o.hours)).toFixed(2)}</Text>
            {o.notes ? <Text style={{ color: C.text, marginTop: 4 }}>{o.notes}</Text> : null}
            {o.status === "offered" && !expired ? <View style={{ marginTop: 10 }}><Button title="Withdraw offer" kind="line" onPress={() => withdraw(o.id)} busy={busy === o.id} /></View> : null}
          </View>
        );
      })}
    </View>
  );
}
