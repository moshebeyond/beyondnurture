import { useEffect, useState } from "react";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../lib/supabase";
import { C } from "../../lib/theme";

export default function TabsLayout() {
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
  const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: import("react-native").ColorValue; size: number }) => <Ionicons name={name} color={color as string} size={size} />;
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: C.green, headerStyle: { backgroundColor: C.bg }, headerTitleStyle: { color: C.text, fontWeight: "700" }, tabBarStyle: { backgroundColor: "#fff" } }}>
      <Tabs.Screen name="index" options={{ title: "Find care", tabBarIcon: icon("search") }} />
      <Tabs.Screen name="work" options={{ title: "My work", href: caregiver ? undefined : null, tabBarIcon: icon("briefcase") }} />
      <Tabs.Screen name="bookings" options={{ title: "Bookings", tabBarIcon: icon("calendar") }} />
      <Tabs.Screen name="messages" options={{ title: "Messages", tabBarIcon: icon("chatbubbles") }} />
      <Tabs.Screen name="alerts" options={{ title: "Alerts", tabBarIcon: icon("notifications"), tabBarBadge: unread > 0 ? unread : undefined }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: icon("person") }} />
    </Tabs>
  );
}
