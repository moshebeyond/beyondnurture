import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APP_BUILD } from "../lib/version";

const BASE = process.env.EXPO_PUBLIC_API_URL ?? "https://nurtche.com";
type Info = { latest: number; required?: boolean; url: string; notes?: string };

// Shows "A new version is ready" with an Update button when this app is older than the newest release.
export default function UpdateBanner() {
  const [info, setInfo] = useState<Info | null>(null);
  const [hidden, setHidden] = useState(false);
  const insets = useSafeAreaInsets();
  const check = useCallback(async () => {
    if (Platform.OS !== "android" || __DEV__) return;
    try {
      const res = await fetch(`${BASE}/api/app-version`, { headers: { "Cache-Control": "no-cache" } });
      const j = (await res.json()) as Info;
      setInfo(j.latest > APP_BUILD ? j : null);
    } catch {}
  }, []);
  useEffect(() => {
    void check();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") void check(); });
    return () => sub.remove();
  }, [check]);
  if (!info || (hidden && !info.required)) return null;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingBottom: Math.max(insets.bottom, 12) + 58, zIndex: 50, elevation: 50 }}>
      <View style={{ backgroundColor: "#0B4F40", borderRadius: 18, padding: 14, shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 10 }}>
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: 17 }}>A new version of Nurtche is ready</Text>
        {info.notes ? <Text style={{ color: "#CFE5DB", marginTop: 3 }}>{info.notes}</Text> : null}
        <View style={{ flexDirection: "row", marginTop: 12 }}>
          <Pressable onPress={() => Linking.openURL(info.url)} style={{ flex: 1, backgroundColor: "#E0662F", borderRadius: 999, paddingVertical: 13, alignItems: "center" }}>
            <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>Update now</Text>
          </Pressable>
          {!info.required ? (
            <Pressable onPress={() => setHidden(true)} style={{ paddingHorizontal: 18, justifyContent: "center" }}>
              <Text style={{ color: "#CFE5DB", fontWeight: "700" }}>Later</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={{ color: "#9FC4B5", fontSize: 12, marginTop: 8 }}>It downloads, then Android asks you to tap Install. Your data stays.</Text>
      </View>
    </View>
  );
}
