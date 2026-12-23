import { ReactNode } from "react";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from "react-native";
import { C, SERIF } from "../lib/theme";

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}
export function Button({ title, onPress, busy, kind = "main", disabled }: { title: string; onPress: () => void; busy?: boolean; kind?: "main" | "line" | "danger"; disabled?: boolean }) {
  const bg = kind === "main" ? C.gold : "transparent";
  const color = kind === "main" ? "#fff" : kind === "danger" ? C.red : C.text;
  const border = kind === "main" ? C.gold : kind === "danger" ? C.red : "#C9D6CC";
  return (
    <Pressable onPress={onPress} disabled={busy || disabled} style={({ pressed }) => [s.btn, { backgroundColor: bg, borderColor: border, opacity: pressed || disabled ? 0.6 : 1 }]}>
      {busy ? <ActivityIndicator color={color} /> : <Text style={[s.btnText, { color }]}>{title}</Text>}
    </Pressable>
  );
}
export function Field(props: TextInputProps & { label?: string }) {
  const { label, style, ...rest } = props;
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <TextInput placeholderTextColor="#8A978D" {...rest} style={[s.input, style]} />
    </View>
  );
}
export function Chip({ text, bg = C.greenSoft, color = C.greenDark }: { text: string; bg?: string; color?: string }) {
  return <View style={[s.chip, { backgroundColor: bg }]}><Text style={{ color, fontSize: 12, fontWeight: "600" }}>{text}</Text></View>;
}
export function Err({ text }: { text: string }) {
  return text ? <Text style={{ color: C.red, marginBottom: 10 }}>{text}</Text> : null;
}
export function Empty({ text }: { text: string }) {
  return <Text style={{ color: C.muted, textAlign: "center", marginTop: 40, paddingHorizontal: 24 }}>{text}</Text>;
}
const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 12 },
  btn: { borderRadius: 999, borderWidth: 1, paddingVertical: 14, paddingHorizontal: 20, alignItems: "center", justifyContent: "center", minHeight: 52 },
  btnText: { fontWeight: "700", fontSize: 16 },
  label: { color: C.text, fontWeight: "600", marginBottom: 6 },
  input: { borderWidth: 1, borderColor: C.border, borderRadius: 12, backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.text },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: "flex-start" },
});

export function Title({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={{ fontFamily: SERIF, fontSize: 28, color: C.text }}>{children}</Text>
      {sub ? <Text style={{ color: C.muted, fontSize: 15, marginTop: 4 }}>{sub}</Text> : null}
    </View>
  );
}
export function Row({ icon, label, hint, onPress, danger }: { icon: React.ComponentProps<typeof Ionicons>["name"]; label: string; hint?: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 15, paddingHorizontal: 16, backgroundColor: pressed ? C.greenSoft : "#fff" })}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: danger ? "#FBE9E7" : C.greenSoft, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={20} color={danger ? C.red : C.green} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 17, fontWeight: "600", color: danger ? C.red : C.text }}>{label}</Text>
        {hint ? <Text style={{ color: C.muted, fontSize: 13, marginTop: 1 }}>{hint}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color="#9AA79D" />
    </Pressable>
  );
}
export function Group({ children }: { children: ReactNode }) {
  return <View style={{ backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: C.border, overflow: "hidden", marginBottom: 16 }}>{children}</View>;
}
export const Divider = () => <View style={{ height: 1, backgroundColor: C.border, marginLeft: 68 }} />;
