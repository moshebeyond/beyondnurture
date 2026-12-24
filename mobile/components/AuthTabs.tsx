import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { C } from "../lib/theme";

// "Create account | Log in" switch, like the website.
export function AuthTabs({ active }: { active: "signup" | "login" }) {
  const router = useRouter();
  const tab = (key: "signup" | "login", label: string) => {
    const on = active === key;
    return (
      <Pressable onPress={() => !on && router.replace(key === "signup" ? "/(auth)/signup" : "/(auth)/login")} style={{ flex: 1, borderRadius: 999, paddingVertical: 18, alignItems: "center", backgroundColor: on ? C.green : "transparent" }}>
        <Text style={{ color: on ? "#fff" : C.green, fontWeight: "700", fontSize: 19 }}>{label}</Text>
      </Pressable>
    );
  };
  return <View style={{ flexDirection: "row", backgroundColor: C.greenSoft, borderRadius: 999, padding: 5, marginBottom: 22 }}>{tab("signup", "Create account")}{tab("login", "Log in")}</View>;
}

export function GreenButton({ title, onPress, busy }: { title: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={busy} style={{ backgroundColor: C.green, borderRadius: 999, minHeight: 64, paddingVertical: 20, justifyContent: "center", alignItems: "center", opacity: busy ? 0.6 : 1, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 4 }}>
      <Text style={{ color: "#fff", fontWeight: "800", fontSize: 22 }}>{busy ? "Please wait…" : title}</Text>
    </Pressable>
  );
}

export function CheckBox({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", marginBottom: 18 }}>
      <View style={{ width: 26, height: 26, borderRadius: 6, backgroundColor: on ? C.green : "#fff", borderWidth: 2, borderColor: on ? C.green : "#8A978D", alignItems: "center", justifyContent: "center" }}>{on ? <Text style={{ color: "#fff", fontWeight: "800" }}>✓</Text> : null}</View>
      <Text style={{ marginLeft: 12, color: C.text, fontSize: 17 }}>{label}</Text>
    </Pressable>
  );
}
