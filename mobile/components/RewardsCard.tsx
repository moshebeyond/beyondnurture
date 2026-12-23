import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { callApi } from "../lib/api";
import { C } from "../lib/theme";
import { Button, Card } from "./ui";

type R = {
  tiers: { hours: number; pct: number }[]; boost: number; min: number;
  month: { start: string; hours: number; boosted: number; pct: number; estimate: number; next: { hours: number; pct: number } | null };
  balance: number; earned: number;
};
const usd = (c: number) => `$${(c / 100).toFixed(2)}`;

export default function RewardsCard() {
  const [r, setR] = useState<R | null>(null);
  const [info, setInfo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => { const x = await callApi<R>("/api/rewards"); if (x.ok) setR(x.data as R); }, []);
  useEffect(() => { load(); }, [load]);
  if (!r) return null;
  const top = r.tiers[r.tiers.length - 1].hours;
  const pctBar = Math.min(100, (r.month.boosted / top) * 100);
  const name = new Date(r.month.start).toLocaleString([], { month: "long", timeZone: "UTC" });
  async function cash() {
    setBusy(true); setMsg("");
    const x = await callApi("/api/rewards/cashout");
    setBusy(false);
    setMsg(x.ok ? "Sent to your payout account." : x.data.error ?? "Something went wrong.");
    load();
  }
  return (
    <Card>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={{ fontWeight: "800", fontSize: 18, color: C.text }}>Rewards</Text>
          <Text style={{ color: C.muted }}>Work more hours on Nurtche, earn a bonus on every job that month.</Text>
        </View>
        <Pressable onPress={() => setInfo(!info)}><Text style={{ color: C.green, fontWeight: "700", textDecorationLine: "underline" }}>How it works</Text></Pressable>
      </View>
      {info ? (
        <View style={{ marginTop: 8, gap: 4 }}>
          {r.tiers.map((t) => <Text key={t.hours} style={{ color: C.muted }}>• {t.hours}+ hours in a month: {t.pct}% bonus on all that month&apos;s bookings</Text>)}
          <Text style={{ color: C.muted }}>• Only finished, paid jobs booked through the app count. Refunded or reported jobs do not.</Text>
          <Text style={{ color: C.muted }}>• Your bonus is added on the 5th of the next month. Withdraw any time once you have {usd(r.min)}.</Text>
        </View>
      ) : null}
      <View style={{ marginTop: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ fontWeight: "600", color: C.text }}>{name}: {r.month.hours.toFixed(1)} hrs{r.month.boosted > r.month.hours ? ` (counts as ${r.month.boosted.toFixed(1)})` : ""}</Text>
          <Text style={{ color: C.muted }}>{r.month.pct}% bonus now</Text>
        </View>
        <View style={{ height: 12, borderRadius: 6, backgroundColor: C.greenSoft, marginTop: 8, overflow: "hidden" }}>
          <View style={{ height: 12, width: `${pctBar}%`, backgroundColor: C.green }} />
        </View>
        <Text style={{ color: C.muted, marginTop: 8 }}>{r.month.next ? `${(r.month.next.hours - r.month.boosted).toFixed(1)} more hours to unlock ${r.month.next.pct}%.` : "You reached the top tier. Great work!"} {r.month.estimate > 0 ? `Estimated bonus so far: ${usd(r.month.estimate)}.` : ""}</Text>
      </View>
      <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderColor: C.border, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View><Text style={{ color: C.muted }}>Rewards balance</Text><Text style={{ fontSize: 26, fontWeight: "800", color: C.greenDark }}>{usd(r.balance)}</Text></View>
        <View style={{ width: 140 }}><Button title={busy ? "Sending…" : "Withdraw"} onPress={cash} busy={busy} disabled={r.balance < r.min} /></View>
      </View>
      {msg ? <Text style={{ color: C.green, fontWeight: "600", marginTop: 8 }}>{msg}</Text> : null}
    </Card>
  );
}
