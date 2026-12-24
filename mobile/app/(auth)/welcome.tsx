import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { Image as XImage } from "expo-image";
import { useRouter } from "expo-router";
import { useFonts, DMSerifDisplay_400Regular } from "@expo-google-fonts/dm-serif-display";
import { C } from "../../lib/theme";

const ORANGE = "#E0662F";
const SERVICES = [
  { key: "senior", name: "Senior Assistance", art: require("../../assets/art-elderly.webp") },
  { key: "child", name: "Babysitting", art: require("../../assets/art-child.webp") },
  { key: "pet", name: "Pet Sitting", art: require("../../assets/art-pet.webp") },
  { key: "house", name: "Housekeeping", art: require("../../assets/art-house.webp") },
];
const WHY = [
  ["Pay only when they accept", "No subscription and no booking fee up front. Your card is charged only once a caregiver says yes."],
  ["One place for all your care", "Senior care, babysitting, pet sitting and housekeeping on one account."],
  ["Your money is protected", "Caregivers are paid after the job. If something goes wrong, report a problem and we pause the payout."],
  ["Your address stays private", "Caregivers see where to go only after they accept."],
];

export default function Welcome() {
  const router = useRouter();
  const [loaded] = useFonts({ DMSerifDisplay_400Regular });
  const serif = loaded ? { fontFamily: "DMSerifDisplay_400Regular" } : { fontWeight: "700" as const };
  const login = () => router.push("/(auth)/login");
  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#fff" }} contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={{ backgroundColor: "#E3F1EA", paddingTop: 64, paddingHorizontal: 22, paddingBottom: 60 }}>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 26 }}>
          <Image source={require("../../assets/logo-mark.png")} style={{ width: 30, height: 30 }} resizeMode="contain" />
          <Text style={[{ fontSize: 26, color: C.green, marginLeft: 8 }, serif]}>Nurtche</Text>
        </View>
        <Text style={{ fontSize: 13, fontWeight: "700", letterSpacing: 2.5, color: ORANGE }}>CARE, CLOSE TO HOME</Text>
        <Text style={[{ fontSize: 40, lineHeight: 44, color: C.green, marginTop: 10 }, serif]}>Need help today? Find it today.</Text>
        <Text style={{ fontSize: 17, color: "#1E5E50", marginTop: 12, lineHeight: 24 }}>See who&apos;s open right now, near you.</Text>
        <Pressable onPress={login} style={({ pressed }) => ({ marginTop: 22, backgroundColor: ORANGE, borderRadius: 999, minHeight: 60, paddingVertical: 18, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ color: "#fff", fontWeight: "800", fontSize: 20 }}>Find care near you</Text>
        </Pressable>
        <Pressable onPress={() => router.push("/(auth)/signup")} style={({ pressed }) => ({ marginTop: 10, borderRadius: 999, minHeight: 60, paddingVertical: 16, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: C.green, opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ color: C.green, fontWeight: "800", fontSize: 19 }}>Create an account</Text>
        </Pressable>
        <Pressable onPress={login} accessibilityLabel="Log in" style={({ pressed }) => ({ marginTop: 10, backgroundColor: C.green, borderRadius: 999, minHeight: 60, paddingVertical: 18, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ color: "#fff", fontWeight: "800", fontSize: 20 }}>Log in</Text>
        </Pressable>
      </View>

      <View style={{ marginTop: -28, paddingHorizontal: 16 }}>
        <Text style={[{ fontSize: 26, color: C.green, textAlign: "center", marginBottom: 14, backgroundColor: "#fff", paddingTop: 6 }, serif]}>Choose the service you need now</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
          {SERVICES.map((s) => (
            <Pressable key={s.key} onPress={login} style={{ width: "48.5%", marginBottom: 12, borderRadius: 22, borderWidth: 2, borderColor: "rgba(255,155,107,0.6)", backgroundColor: "#fff", padding: 8 }}>
              <View style={{ height: 120, borderRadius: 14, backgroundColor: C.bg, alignItems: "center", justifyContent: "center", padding: 6 }}>
                <XImage source={s.art} style={{ width: "100%", height: "100%" }} contentFit="contain" />
              </View>
              <Text style={[{ fontSize: 18, color: C.green, textAlign: "center", marginTop: 10 }, serif]}>{s.name}</Text>
              <View style={{ marginTop: 8, backgroundColor: ORANGE, borderRadius: 999, paddingVertical: 9, alignItems: "center" }}><Text style={{ color: "#fff", fontWeight: "700" }}>Choose →</Text></View>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={{ backgroundColor: C.green, paddingVertical: 16, paddingHorizontal: 20, marginTop: 8 }}>
        <Text style={{ color: "#EFE8D8", textAlign: "center", fontWeight: "600" }}>• No subscription, pay when they accept</Text>
        <Text style={{ color: "#EFE8D8", textAlign: "center", fontWeight: "600", marginTop: 6 }}>• Payments held until the job is done</Text>
      </View>

      <View style={{ backgroundColor: C.bg, paddingHorizontal: 16, paddingTop: 30, paddingBottom: 10 }}>
        <Text style={[{ fontSize: 28, color: C.green, textAlign: "center" }, serif]}>Why families choose Nurtche</Text>
        <Text style={{ color: "#3E4D43", textAlign: "center", marginTop: 8, marginBottom: 16 }}>Care from people in your neighbourhood, with tools that help you choose.</Text>
        {WHY.map(([t, d]) => (
          <View key={t} style={{ backgroundColor: "#fff", borderRadius: 22, borderWidth: 1, borderColor: C.border, padding: 18, marginBottom: 12 }}>
            <Text style={[{ fontSize: 21, color: C.green }, serif]}>{t}</Text>
            <Text style={{ color: "#3E4D43", marginTop: 6, lineHeight: 21 }}>{d}</Text>
          </View>
        ))}
        <Pressable onPress={login} style={({ pressed }) => ({ marginTop: 6, backgroundColor: ORANGE, borderRadius: 999, paddingVertical: 15, alignItems: "center", opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ color: "#fff", fontWeight: "700", fontSize: 17 }}>Find care near you</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
