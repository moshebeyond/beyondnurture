import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { supabase } from "../lib/supabase";
import { C } from "../lib/theme";
import { Button, Card, Err, Field } from "./ui";

type Row = { id: string; listing_id: string | null; day: string; start_time: string | null; end_time: string | null };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayText = (s: string) => { const [y, m, d] = s.split("-").map(Number); return `${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${MONTHS[m - 1]} ${d}`; };
const t12 = (t: string) => { const h = Number(t.slice(0, 2)); return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? "pm" : "am"}`; };
const when = (r: Row) => `${dayText(r.day)} · ${r.start_time && r.end_time ? `${t12(r.start_time)} to ${t12(r.end_time)}` : "All day"}`;
const okTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

// Days or hours a caregiver is NOT available (same table the website's "Days off" uses). Applies to all services.
export default function TimeOffEditor({ uid }: { uid: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [day, setDay] = useState("");
  const [allDay, setAllDay] = useState(true);
  const [from, setFrom] = useState("09:00");
  const [to, setTo] = useState("12:00");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const days = Array.from({ length: 45 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });

  const load = useCallback(async () => {
    const { data } = await supabase.from("provider_time_off").select("id, listing_id, day, start_time, end_time").eq("provider_id", uid).gte("day", iso(new Date())).is("listing_id", null).order("day").order("start_time", { nullsFirst: true });
    setRows((data ?? []) as Row[]);
  }, [uid]);
  useEffect(() => { load(); }, [load]);

  async function add() {
    setErr("");
    if (!day) return setErr("Choose a date.");
    if (!allDay && (!okTime(from) || !okTime(to) || to <= from)) return setErr("Use times like 09:00 and 17:00, with the end after the start.");
    setBusy(true);
    const { error } = await supabase.from("provider_time_off").insert({ provider_id: uid, listing_id: null, day, start_time: allDay ? null : from, end_time: allDay ? null : to });
    setBusy(false);
    if (error) return setErr("Could not save. Please try again.");
    setDay(""); load();
  }
  async function remove(id: string) { await supabase.from("provider_time_off").delete().eq("id", id); load(); }

  return (
    <Card>
      <Text style={{ color: C.muted, marginBottom: 8 }}>Block days or hours you can't work. Customers won't be able to book them.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {days.map((d) => {
          const k = iso(d); const sel = day === k;
          return (
            <Pressable key={k} onPress={() => setDay(k)} style={{ width: 58, paddingVertical: 9, marginRight: 8, borderRadius: 14, alignItems: "center", borderWidth: 1, borderColor: sel ? C.green : C.border, backgroundColor: sel ? C.green : "#fff" }}>
              <Text style={{ color: sel ? "#fff" : C.muted, fontSize: 12 }}>{WD[d.getDay()]}</Text>
              <Text style={{ color: sel ? "#fff" : C.text, fontSize: 18, fontWeight: "800" }}>{d.getDate()}</Text>
              <Text style={{ color: sel ? "#fff" : C.muted, fontSize: 12 }}>{MONTHS[d.getMonth()]}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ flexDirection: "row", alignItems: "center", marginVertical: 10 }}>
        <Switch value={allDay} onValueChange={setAllDay} trackColor={{ true: C.green }} /><Text style={{ marginLeft: 10, color: C.text }}>All day</Text>
      </View>
      {!allDay ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="From (24h)" value={from} onChangeText={setFrom} placeholder="09:00" maxLength={5} /></View>
          <View style={{ flex: 1 }}><Field label="To (24h)" value={to} onChangeText={setTo} placeholder="12:00" maxLength={5} /></View>
        </View>
      ) : null}
      <Err text={err} />
      <Button title="Block this time" kind="line" onPress={add} busy={busy} />
      {rows.length ? rows.map((r) => (
        <View key={r.id} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#F3F7F3", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, marginTop: 8 }}>
          <Text style={{ color: C.text, flex: 1 }}>{when(r)}</Text>
          <Pressable onPress={() => remove(r.id)}><Text style={{ color: C.red, fontWeight: "600", textDecorationLine: "underline" }}>Remove</Text></Pressable>
        </View>
      )) : <Text style={{ color: C.muted, marginTop: 10 }}>No days off yet.</Text>}
    </Card>
  );
}
