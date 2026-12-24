import { useEffect, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { Tabs, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../lib/supabase";
import { C, SERIF } from "../../lib/theme";

export default function TabsLayout() {
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const [caregiver, setCaregiver] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setInterval>;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const uid = s.session?.user.id;
      if (!uid) return;
      const { data: pp } = await supabase.from("provider_profiles").select("id").eq("id", uid).maybeSingle();
      setCaregiver(!!pp);
      const load = async () => {
        const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false);
        setUnread(count ?? 0);
      };
      load(); t = setInterval(load, 30000);
    })();
    return () => clearInterval(t);
  }, []);
  const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: import("react-native").ColorValue; size: number }) => <Ionicons name={name} color={color as string} size={size + 2} />;
  const bell = (light?: boolean) => () => (
    <Pressable onPress={() => router.push("/alerts")} accessibilityLabel="Notifications" hitSlop={10} style={{ marginRight: 16 }}>
      <Ionicons name="notifications-outline" size={26} color={light ? "#fff" : C.green} />
      {unread > 0 ? (
        <View style={{ position: "absolute", top: -4, right: -6, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.gold, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
          <Text style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}>{unread > 9 ? "9+" : unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
  return (
    <Tabs screenOptions={{
      tabBarActiveTintColor: C.green, tabBarInactiveTintColor: "#7A8A7E",
      tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      tabBarStyle: { backgroundColor: "#fff", height: 64, paddingTop: 6, paddingBottom: 8, borderTopColor: C.border },
      headerStyle: { backgroundColor: C.bg }, headerShadowVisible: false,
      headerTitleStyle: { color: C.green, fontFamily: SERIF, fontSize: 24 }, headerTitleAlign: "left", headerRight: bell(),
    }}>
      <Tabs.Screen name="index" options={{ title: "Nurtche", headerTitle: () => (<View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Image source={require("../../assets/logo-mark.png")} style={{ width: 34, height: 34, borderRadius: 8 }} /><Text style={{ color: C.green, fontFamily: SERIF, fontSize: 24 }}>Nurtche</Text></View>), tabBarLabel: "Home", tabBarIcon: icon("home-outline") }} />
      <Tabs.Screen name="work" options={{ title: "My work", headerStyle: { backgroundColor: "#0B4F40" }, headerTitleStyle: { color: "#fff", fontFamily: SERIF, fontSize: 24 }, headerRight: bell(true), href: caregiver ? undefined : null, tabBarIcon: icon("briefcase-outline") }} />
      <Tabs.Screen name="bookings" options={{ title: "My bookings", tabBarLabel: "Bookings", tabBarIcon: icon("calendar-outline") }} />
      <Tabs.Screen name="messages" options={{ title: "Messages", tabBarIcon: icon("chatbubble-ellipses-outline") }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: icon("person-circle-outline") }} />
    </Tabs>
  );
}
