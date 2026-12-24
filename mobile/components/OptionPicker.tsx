import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Service } from "../lib/supabase";
import { CATEGORY_TITLE, SERVICE_CATEGORIES, presetsFor, OptCategory } from "../lib/options";
import { C } from "../lib/theme";

export type OptDraft = Record<string, { label: string; extra: string }[]>;

// Used while creating a listing: pick what you offer and an extra hourly price for each. Saved with the listing.
export default function OptionPicker({ service, value, onChange }: { service: Service; value: OptDraft; onChange: (v: OptDraft) => void }) {
  const cats = SERVICE_CATEGORIES[service] ?? [];
  const [custom, setCustom] = useState<Record<string, string>>({});
  if (!cats.length) return null;
  const add = (cat: OptCategory, label: string) => {
    const l = label.trim().slice(0, 60);
    const mine = value[cat] ?? [];
    if (!l || mine.some((m) => m.label.toLowerCase() === l.toLowerCase())) return;
    onChange({ ...value, [cat]: [...mine, { label: l, extra: "0" }] });
  };
  const setExtra = (cat: string, label: string, extra: string) => onChange({ ...value, [cat]: (value[cat] ?? []).map((m) => (m.label === label ? { ...m, extra: extra.replace(/[^\d.]/g, "") } : m)) });
  const remove = (cat: string, label: string) => onChange({ ...value, [cat]: (value[cat] ?? []).filter((m) => m.label !== label) });
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ fontWeight: "800", color: C.text, fontSize: 16 }}>What you offer, with a separate price for each</Text>
      <Text style={{ color: C.muted, marginTop: 2 }}>Tap to add. The amount is an extra charge per hour on top of your hourly rate ($0 means no extra charge). Customers pick from these when they book.</Text>
      {cats.map((cat) => {
        const mine = value[cat] ?? [];
        const left = presetsFor(cat, service).filter((p) => !mine.some((m) => m.label === p));
        return (
          <View key={cat} style={{ marginTop: 12 }}>
            <Text style={{ fontWeight: "700", color: C.text }}>{CATEGORY_TITLE[cat]}</Text>
            {mine.map((r) => (
              <View key={r.label} style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#F3F7F3", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, marginTop: 8 }}>
                <Text style={{ flex: 1, fontWeight: "600", color: C.text }}>{r.label}</Text>
                <Text style={{ color: C.muted }}>+$</Text>
                <TextInput value={r.extra} onChangeText={(v) => setExtra(cat, r.label, v)} keyboardType="decimal-pad" style={{ width: 56, borderWidth: 1, borderColor: C.border, borderRadius: 8, backgroundColor: "#fff", paddingHorizontal: 8, paddingVertical: 4, marginHorizontal: 4, color: C.text }} />
                <Text style={{ color: C.muted, marginRight: 10 }}>/hr</Text>
                <Pressable onPress={() => remove(cat, r.label)} hitSlop={8}><Text style={{ color: C.red, fontWeight: "700" }}>Remove</Text></Pressable>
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
              <Pressable onPress={() => { add(cat, custom[cat] ?? ""); setCustom((c) => ({ ...c, [cat]: "" })); }} style={{ borderWidth: 1, borderColor: C.green, borderRadius: 10, paddingHorizontal: 16, justifyContent: "center", marginLeft: 8 }}>
                <Text style={{ color: C.green, fontWeight: "700" }}>Add</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}
