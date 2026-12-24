import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { supabase, Service } from "../lib/supabase";
import { CATEGORY_TITLE, SERVICE_CATEGORIES, presetsFor, ListingOption, OptCategory } from "../lib/options";
import { C } from "../lib/theme";

// What the caregiver offers (pet types, pet services, care types, ages) with a separate extra price for each.
// Same choices as the website. Changes save right away.
export default function OptionsEditor({ listingId, service }: { listingId: string; service: Service }) {
  const cats = SERVICE_CATEGORIES[service] ?? [];
  const [rows, setRows] = useState<ListingOption[]>([]);
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const { data } = await supabase.from("listing_options").select("id, listing_id, category, label, extra_hourly").eq("listing_id", listingId).order("created_at");
    setRows(((data ?? []) as ListingOption[]).map((r) => ({ ...r, extra_hourly: Number(r.extra_hourly) })));
  }, [listingId]);
  useEffect(() => { void load(); }, [load]);
  if (!cats.length) return null;

  async function add(cat: OptCategory, label: string) {
    const l = label.trim().slice(0, 60);
    if (!l || rows.some((r) => r.category === cat && r.label.toLowerCase() === l.toLowerCase())) return;
    setMsg("");
    const { error } = await supabase.from("listing_options").insert({ listing_id: listingId, category: cat, label: l, extra_hourly: 0 });
    if (error) setMsg("Could not add that. Please try again.");
    void load();
  }
  async function setExtra(id: string, v: string) {
    const n = Math.max(0, Math.min(200, Number(v) || 0));
    await supabase.from("listing_options").update({ extra_hourly: n }).eq("id", id);
    setMsg("Saved.");
    void load();
  }
  async function remove(id: string) {
    await supabase.from("listing_options").delete().eq("id", id);
    void load();
  }

  return (
    <View style={{ borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 14, marginBottom: 14 }}>
      <Text style={{ fontWeight: "800", color: C.text, fontSize: 16 }}>What you offer, with a separate price for each</Text>
      <Text style={{ color: C.muted, marginTop: 2, marginBottom: 4 }}>Tap to add. The amount is an extra charge per hour on top of your hourly rate ($0 means no extra charge). Customers pick from these when they book. Changes save right away.</Text>
      {cats.map((cat) => {
        const mine = rows.filter((r) => r.category === cat);
        const left = presetsFor(cat, service).filter((p) => !mine.some((m) => m.label === p));
        return (
          <View key={cat} style={{ marginTop: 12 }}>
            <Text style={{ fontWeight: "700", color: C.text }}>{CATEGORY_TITLE[cat]}</Text>
            {mine.map((r) => (
              <View key={r.id} style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#F3F7F3", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, marginTop: 8 }}>
                <Text style={{ flex: 1, fontWeight: "600", color: C.text }}>{r.label}</Text>
                <Text style={{ color: C.muted }}>+$</Text>
                <TextInput defaultValue={String(r.extra_hourly)} keyboardType="decimal-pad" onEndEditing={(e) => setExtra(r.id, e.nativeEvent.text)} style={{ width: 56, borderWidth: 1, borderColor: C.border, borderRadius: 8, backgroundColor: "#fff", paddingHorizontal: 8, paddingVertical: 4, marginHorizontal: 4, color: C.text }} />
                <Text style={{ color: C.muted, marginRight: 10 }}>/hr</Text>
                <Pressable onPress={() => remove(r.id)} hitSlop={8}><Text style={{ color: C.red, fontWeight: "700" }}>Remove</Text></Pressable>
              </View>
            ))}
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 8 }}>
              {left.map((p) => (
                <Pressable key={p} onPress={() => add(cat, p)} style={{ borderWidth: 1, borderColor: C.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginRight: 6, marginBottom: 6 }}>
                  <Text style={{ color: C.text, fontWeight: "600" }}>+ {p}</Text>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: "row", marginTop: 4 }}>
              <TextInput placeholder="Add your own" placeholderTextColor={C.muted} maxLength={60} value={custom[cat] ?? ""} onChangeText={(v) => setCustom((c) => ({ ...c, [cat]: v }))} style={{ flex: 1, borderWidth: 1, borderColor: C.border, borderRadius: 10, backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 8, color: C.text }} />
              <Pressable onPress={() => { void add(cat, custom[cat] ?? ""); setCustom((c) => ({ ...c, [cat]: "" })); }} style={{ borderWidth: 1, borderColor: C.green, borderRadius: 10, paddingHorizontal: 16, justifyContent: "center", marginLeft: 8 }}>
                <Text style={{ color: C.green, fontWeight: "700" }}>Add</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
      {msg ? <Text style={{ marginTop: 8, color: msg === "Saved." ? C.green : C.red, fontWeight: "600" }}>{msg}</Text> : null}
    </View>
  );
}
