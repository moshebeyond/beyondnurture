import { useState } from "react";
import { Alert, Switch, Text, View } from "react-native";
import { supabase, SERVICES, Service } from "../lib/supabase";
import { countNoun, hasCount } from "../lib/headcount";
import { C } from "../lib/theme";
import { Button, Card, Field } from "./ui";

export type Listing = { id: string; service: Service; hourly_rate: number; bio: string | null; travel_radius_miles: number | null; min_hours: number; max_count: number | null; extra_rate: number; included_count: number; min_notice_hours: number; auto_accept: boolean | null };

// One service listing: price, distance, minimum hours, notice, head count rules and the auto-accept override.
export default function ListingEditor({ l, onChanged, canRemove }: { l: Listing; onChanged: () => void; canRemove: boolean }) {
  const [rate, setRate] = useState(String(l.hourly_rate));
  const [bio, setBio] = useState(l.bio ?? "");
  const [miles, setMiles] = useState(String(l.travel_radius_miles ?? 10));
  const [minh, setMinh] = useState(String(l.min_hours));
  const [notice, setNotice] = useState(String(l.min_notice_hours ?? 1));
  const [maxc, setMaxc] = useState(l.max_count == null ? "" : String(l.max_count));
  const [extra, setExtra] = useState(String(l.extra_rate ?? 0));
  const [incl, setIncl] = useState(String(l.included_count ?? 1));
  const [auto, setAuto] = useState<"default" | "on" | "off">(l.auto_accept == null ? "default" : l.auto_accept ? "on" : "off");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const counts = hasCount(l.service);

  async function save() {
    setMsg("");
    const r = Number(rate), m = Number(miles), mh = Number(minh), nt = Number(notice), ex = Number(extra), inc = Number(incl);
    const mc = maxc.trim() === "" ? null : Number(maxc);
    if (!(r >= 5 && r <= 500)) return setMsg("Enter an hourly rate between $5 and $500.");
    if (!(m >= 1 && m <= 100)) return setMsg("Travel distance must be between 1 and 100 miles.");
    if (!(mh >= 0.5 && mh <= 12)) return setMsg("Minimum hours must be between 0.5 and 12.");
    if (!(nt >= 0 && nt <= 720)) return setMsg("Notice must be between 0 and 720 hours.");
    if (counts) {
      if (mc != null && !(mc >= 1 && mc <= 20)) return setMsg("The most you can take at a time must be between 1 and 20.");
      if (!(inc >= 1 && inc <= 20)) return setMsg("How many are included must be between 1 and 20.");
      if (mc != null && mc < inc) return setMsg("The most you can take can't be less than the number included in your price.");
      if (!(ex >= 0 && ex <= 200)) return setMsg("The extra charge must be between $0 and $200 per hour.");
    }
    setBusy(true);
    const patch = { hourly_rate: r, bio: bio.trim() || null, travel_radius_miles: m, min_hours: mh, min_notice_hours: nt, auto_accept: auto === "default" ? null : auto === "on", ...(counts ? { max_count: mc, extra_rate: ex, included_count: inc } : {}) };
    const { error } = await supabase.from("provider_listings").update(patch).eq("id", l.id);
    setBusy(false);
    setMsg(error ? "Could not save. Please try again." : "Saved.");
    if (!error) onChanged();
  }
  function remove() {
    Alert.alert("Remove this service?", "Customers will no longer be able to book it.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: async () => {
        const { error } = await supabase.rpc("remove_listing", { p_listing: l.id });
        if (error) return setMsg(error.message.includes("last") || error.message.includes("only") ? "You need at least one service listed." : "Could not remove it.");
        onChanged();
      } },
    ]);
  }
  const opts: { k: typeof auto; t: string }[] = [{ k: "default", t: "Use my default" }, { k: "on", t: "Always auto-accept" }, { k: "off", t: "Never auto-accept" }];
  return (
    <Card>
      <Text style={{ fontSize: 17, fontWeight: "800", color: C.text, marginBottom: 10 }}>{SERVICES[l.service]}</Text>
      <Field label="Hourly rate ($)" value={rate} onChangeText={setRate} keyboardType="decimal-pad" />
      <Field label="About this service" value={bio} onChangeText={setBio} multiline style={{ minHeight: 70, textAlignVertical: "top" }} />
      <Field label="How far you travel (miles)" value={miles} onChangeText={setMiles} keyboardType="number-pad" />
      <Field label="Minimum hours per booking" value={minh} onChangeText={setMinh} keyboardType="decimal-pad" />
      <Field label="Notice needed before a booking (hours)" value={notice} onChangeText={setNotice} keyboardType="number-pad" />
      {counts ? (<>
        <Field label={`Included in your price (${countNoun(l.service, 2)})`} value={incl} onChangeText={setIncl} keyboardType="number-pad" />
        <Field label="Extra charge per additional one ($/hr)" value={extra} onChangeText={setExtra} keyboardType="decimal-pad" />
        <Field label="Most you can take at a time (blank = no limit)" value={maxc} onChangeText={setMaxc} keyboardType="number-pad" />
      </>) : null}
      <Text style={{ fontWeight: "600", color: C.text, marginBottom: 6 }}>Auto-accept for this service</Text>
      <View style={{ gap: 6, marginBottom: 12 }}>
        {opts.map((o) => (
          <View key={o.k} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ color: C.text }}>{o.t}</Text><Switch value={auto === o.k} onValueChange={() => setAuto(o.k)} trackColor={{ true: C.green }} />
          </View>
        ))}
      </View>
      {msg ? <Text style={{ color: msg === "Saved." ? C.green : C.red, fontWeight: "600", marginBottom: 8 }}>{msg}</Text> : null}
      <Button title="Save" onPress={save} busy={busy} />
      {canRemove ? <View style={{ marginTop: 8 }}><Button title="Remove this service" kind="danger" onPress={remove} /></View> : null}
    </Card>
  );
}
