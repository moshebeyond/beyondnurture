import { useEffect, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { supabase } from "../lib/supabase";
import { C } from "../lib/theme";
import { Button, Card, Field } from "./ui";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
type Range = { start: string; end: string };
type Day = { on: boolean; ranges: Range[] };
const empty = (): Day[] => DAYS.map(() => ({ on: false, ranges: [{ start: "09:00", end: "17:00" }] }));
const ok = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

// General weekly hours (the same hours the website saves under "Profile and availability").
export default function HoursEditor({ uid }: { uid: string }) {
  const [week, setWeek] = useState<Day[]>(empty());
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("provider_availability").select("weekday, start_time, end_time").eq("provider_id", uid).is("listing_id", null);
      const w = empty();
      (data ?? []).forEach((a) => {
        const rg = { start: String(a.start_time).slice(0, 5), end: String(a.end_time).slice(0, 5) };
        w[a.weekday] = w[a.weekday].on ? { on: true, ranges: [...w[a.weekday].ranges, rg] } : { on: true, ranges: [rg] };
      });
      setWeek(w);
    })();
  }, [uid]);

  const setDay = (i: number, p: Partial<Day>) => setWeek((w) => w.map((d, j) => (j === i ? { ...d, ...p } : d)));
  const setRange = (i: number, k: number, p: Partial<Range>) => setDay(i, { ranges: week[i].ranges.map((r, j) => (j === k ? { ...r, ...p } : r)) });

  async function save() {
    setMsg("");
    for (let i = 0; i < 7; i++) {
      const d = week[i];
      if (!d.on) continue;
      const rs = [...d.ranges].sort((a, b) => a.start.localeCompare(b.start));
      for (let j = 0; j < rs.length; j++) {
        if (!ok(rs[j].start) || !ok(rs[j].end)) return setMsg(`${DAYS[i]}: use 24-hour times like 09:00 and 17:30.`);
        if (rs[j].end <= rs[j].start) return setMsg(`${DAYS[i]}: each end time must be after its start time.`);
        if (j > 0 && rs[j].start < rs[j - 1].end) return setMsg(`${DAYS[i]}: the time frames overlap.`);
      }
    }
    setBusy(true);
    const rows = week.flatMap((d, i) => (d.on ? d.ranges.map((r) => ({ provider_id: uid, weekday: i, start_time: r.start, end_time: r.end, listing_id: null })) : []));
    const e1 = (await supabase.from("provider_availability").delete().eq("provider_id", uid).is("listing_id", null)).error;
    const e2 = rows.length ? (await supabase.from("provider_availability").insert(rows)).error : null;
    setBusy(false);
    setMsg(e1 || e2 ? "Could not save your hours. Please try again." : "Hours saved.");
  }

  return (
    <Card>
      <Text style={{ color: C.muted, marginBottom: 10 }}>Times are New York time, 24-hour (for example 09:00 to 17:00). Days left off are not bookable.</Text>
      {week.map((d, i) => (
        <View key={DAYS[i]} style={{ marginBottom: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontWeight: "700", color: C.text }}>{DAYS[i]}</Text>
            <Switch value={d.on} onValueChange={(v) => setDay(i, { on: v })} trackColor={{ true: C.green }} />
          </View>
          {d.on ? (<>
            {d.ranges.map((r, k) => (
              <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 }}>
                <Field value={r.start} onChangeText={(v) => setRange(i, k, { start: v })} style={{ width: 90, textAlign: "center" }} maxLength={5} keyboardType="numbers-and-punctuation" />
                <Text style={{ color: C.text, marginBottom: 12 }}>to</Text>
                <Field value={r.end} onChangeText={(v) => setRange(i, k, { end: v })} style={{ width: 90, textAlign: "center" }} maxLength={5} keyboardType="numbers-and-punctuation" />
                {d.ranges.length > 1 ? <Pressable onPress={() => setDay(i, { ranges: d.ranges.filter((_, j) => j !== k) })}><Text style={{ color: C.red, fontSize: 22, marginBottom: 12 }}>×</Text></Pressable> : null}
              </View>
            ))}
            <Pressable onPress={() => setDay(i, { ranges: [...d.ranges, { start: "18:00", end: "20:00" }] })}><Text style={{ color: C.green, fontWeight: "600" }}>+ Add another time frame</Text></Pressable>
          </>) : null}
        </View>
      ))}
      {msg ? <Text style={{ color: msg === "Hours saved." ? C.green : C.red, fontWeight: "600", marginBottom: 8 }}>{msg}</Text> : null}
      <Button title="Save hours" onPress={save} busy={busy} />
    </Card>
  );
}
