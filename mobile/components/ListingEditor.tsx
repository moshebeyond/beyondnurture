import { useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { Image } from "expo-image";
import { supabase, SERVICES, Service } from "../lib/supabase";
import { countNoun, hasCount } from "../lib/headcount";
import { C } from "../lib/theme";
import { Button, Field } from "./ui";
import OptionsEditor from "./OptionsEditor";

const ART: Record<string, number> = { senior: require("../assets/art-elderly.webp"), child: require("../assets/art-child.webp"), pet: require("../assets/art-pet.webp"), house: require("../assets/art-house.webp") };
const Pill = ({ t, bg = "#F3EFE4", color = C.text }: { t: string; bg?: string; color?: string }) => <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, marginRight: 6, marginBottom: 6 }}><Text style={{ color, fontWeight: "600", fontSize: 13 }}>{t}</Text></View>;
const noticeText = (h: number) => (h === 0 ? "No notice" : h < 24 ? `${h} hr` : h % 24 === 0 ? `${h / 24} day${h === 24 ? "" : "s"}` : `${h} hr`);

export type Listing = { id: string; service: Service; hourly_rate: number; bio: string | null; travel_radius_miles: number | null; min_hours: number; max_count: number | null; extra_rate: number; included_count: number; min_notice_hours: number; auto_accept: boolean | null };

// One service listing: price, distance, minimum hours, notice, head count rules and the auto-accept override.
export default function ListingEditor({ l, onChanged, canRemove, status }: { l: Listing; onChanged: () => void; canRemove: boolean; status?: string }) {
  const [open, setOpen] = useState(false);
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
    setMsg(error ? (error.message.startsWith("senior_license:") ? error.message.slice(15).trim() : "Could not save. Please try again.") : "Saved.");
    if (!error) { onChanged(); setOpen(false); }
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
  const mi = l.travel_radius_miles ?? 10;
  return (
    <>
    <Pressable onPress={() => setOpen(true)} style={{ backgroundColor: "#fff", borderRadius: 24, borderWidth: 1, borderColor: "#BFD3C7", overflow: "hidden", marginBottom: 14 }}>
      <View style={{ height: 150, backgroundColor: "#F3EFE4", alignItems: "center", justifyContent: "center", padding: 10 }}>
        <Image source={ART[l.service]} style={{ width: "100%", height: "100%" }} contentFit="contain" />
      </View>
      <View style={{ padding: 18 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
          <Text style={{ fontSize: 24, fontWeight: "800", color: C.text, flex: 1, paddingRight: 8 }}>{SERVICES[l.service]}</Text>
          <View style={{ backgroundColor: "#E3F1EA", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}><Text style={{ color: C.green, fontWeight: "800", fontSize: 18 }}>${l.hourly_rate}<Text style={{ fontSize: 13, fontWeight: "600" }}>/hr</Text></Text></View>
        </View>
        <Text numberOfLines={2} style={{ color: C.muted, marginTop: 8, fontSize: 16, minHeight: 44 }}>{l.bio || "No description yet. Tap to add one."}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 10 }}>
          <Pill t={`Up to ${mi} miles`} /><Pill t={`${Number(l.min_hours)} hr minimum`} /><Pill t={`Book ${noticeText(Number(l.min_notice_hours ?? 1))} ahead`} />
          {l.auto_accept === true ? <Pill t="Auto-accept on" bg="#DDF1E6" color="#0B5F4D" /> : l.auto_accept === false ? <Pill t="Auto-accept off" /> : null}
          {counts ? <Pill t={`${l.included_count ?? 1} ${countNoun(l.service, l.included_count ?? 1)} included`} /> : null}
          {counts && Number(l.extra_rate) > 0 ? <Pill t={`+$${Number(l.extra_rate)}/hr each additional`} /> : null}
          {counts && l.max_count != null ? <Pill t={`Max ${l.max_count}`} /> : null}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
          {status === "approved" ? <Pill t="● Active" bg="#DDF1E6" color="#0B5F4D" /> : <Pill t={status === "suspended" ? "Suspended" : "Pending review"} bg="#FCEBCB" color="#8A5A00" />}
          <Text style={{ color: C.green, fontWeight: "700" }}>Tap to edit</Text>
        </View>
      </View>
    </Pressable>
    <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }} onPress={() => setOpen(false)}>
        <Pressable onPress={() => {}} style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: "92%", width: "100%", maxWidth: 560, alignSelf: "center" }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <Text style={{ fontSize: 26, fontWeight: "800", color: C.text }}>{SERVICES[l.service]}</Text>
        <Pressable onPress={() => setOpen(false)} hitSlop={10} style={{ backgroundColor: "#EEF3EE", borderRadius: 999, width: 36, height: 36, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 22, fontWeight: "700", color: C.text }}>×</Text></Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled">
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
      <OptionsEditor listingId={l.id} service={l.service} />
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
      <View style={{ height: 20 }} />
      </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
    </>
  );
}
