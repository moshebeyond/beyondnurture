import { useEffect, useState } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Session } from "@supabase/supabase-js";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../lib/supabase";
import { C } from "../lib/theme";
import { registerForPush } from "../lib/push";
import { StripeProvider } from "@stripe/stripe-react-native";
import * as Notifications from "expo-notifications";
import * as Updates from "expo-updates";
import { useFonts, DMSerifDisplay_400Regular } from "@expo-google-fonts/dm-serif-display";
import { SERIF } from "../lib/theme";
import UpdateBanner from "../components/UpdateBanner";

export default function Root() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const segments = useSegments();
  const router = useRouter();
  // Fetch and apply a new version of the app as soon as it is opened.
  useEffect(() => {
    if (__DEV__) return;
    (async () => {
      try {
        const u = await Updates.checkForUpdateAsync();
        if (u.isAvailable) { await Updates.fetchUpdateAsync(); await Updates.reloadAsync(); }
      } catch {}
    })();
  }, []);
  const [fontsReady, fontErr] = useFonts({ DMSerifDisplay_400Regular });

  useEffect(() => {
    // "Stay signed in" off: sign out when the app is opened again.
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session && (await AsyncStorage.getItem("stay_signed_in")) === "0") {
        await supabase.auth.signOut();
        setSession(null);
        return;
      }
      if (data.session) {
        // Make sure the server still accepts this login (it may have been ended on another device).
        const chk = await supabase.auth.getUser();
        if (chk.error && (chk.error.status === 401 || chk.error.status === 403)) {
          await supabase.auth.signOut({ scope: "local" });
          setSession(null);
          return;
        }
      }
      setSession(data.session);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Tapping a push opens the matching screen.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const link = String((r.notification.request.content.data as { link?: string } | undefined)?.link ?? "");
      router.push(link.includes("message") ? "/(tabs)/messages" : link.includes("booking") || link.includes("dashboard") ? "/(tabs)/bookings" : "/alerts");
    });
    return () => sub.remove();
  }, [router]);

  useEffect(() => {
    if (session === undefined) return;
    const inAuth = segments[0] === "(auth)";
    if (!session && !inAuth) router.replace("/(auth)/welcome");
    else if (session && inAuth) router.replace("/(tabs)");
    if (session) registerForPush(session.user.id);
  }, [session, segments, router]);

  if (session === undefined || (!fontsReady && !fontErr)) {
    return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg }}><ActivityIndicator color={C.green} /></View>;
  }
  return (
    <StripeProvider publishableKey={process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ""} urlScheme="nurtche" merchantIdentifier="merchant.com.nurtche.app">
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerRight: () => (<Pressable onPress={() => router.navigate("/(tabs)/account")} hitSlop={10} accessibilityLabel="My account"><Ionicons name="person-circle-outline" size={30} color={C.green} /></Pressable>), headerTintColor: C.green, headerStyle: { backgroundColor: C.bg }, headerTitleStyle: { color: C.text, fontFamily: SERIF, fontSize: 20 }, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="provider/[id]" options={{ title: "Caregiver" }} />
        <Stack.Screen name="thread/[id]" options={{ title: "Messages" }} />
        <Stack.Screen name="book/[id]" options={{ title: "Book" }} />
        <Stack.Screen name="alerts" options={{ title: "Notifications" }} />
      </Stack>
      <UpdateBanner />
    </StripeProvider>
  );
}
