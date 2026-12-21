import { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from "react-native";
import { C } from "../lib/theme";

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}
export function Button({ title, onPress, busy, kind = "main", disabled }: { title: string; onPress: () => void; busy?: boolean; kind?: "main" | "line" | "danger"; disabled?: boolean }) {
  const bg = kind === "main" ? C.green : "transparent";
  const color = kind === "main" ? "#fff" : kind === "danger" ? C.red : C.text;
  const border = kind === "main" ? C.green : kind === "danger" ? C.red : "#C9D6CC";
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
  btn: { borderRadius: 999, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", minHeight: 46 },
  btnText: { fontWeight: "700", fontSize: 15 },
  label: { color: C.text, fontWeight: "600", marginBottom: 6 },
  input: { borderWidth: 1, borderColor: C.border, borderRadius: 12, backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.text },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: "flex-start" },
});
