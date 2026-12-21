import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { supabase } from "./supabase";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
});

let done = "";
// Asks for permission and saves this phone's push token so the server can send booking and message alerts.
export async function registerForPush(userId: string) {
  if (done === userId || !Device.isDevice) return;
  done = userId;
  try {
    if (Platform.OS === "android") await Notifications.setNotificationChannelAsync("default", { name: "Nurtche", importance: Notifications.AndroidImportance.HIGH });
    const cur = await Notifications.getPermissionsAsync();
    const ok = cur.granted || (await Notifications.requestPermissionsAsync()).granted;
    if (!ok) return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId || String(projectId).startsWith("REPLACE")) return;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await supabase.from("push_tokens").upsert({ user_id: userId, token, platform: Platform.OS }, { onConflict: "token" });
  } catch {}
}
