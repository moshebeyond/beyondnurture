import { useCallback, useState } from "react";
import { Alert, Image, Linking, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import * as Updates from "expo-updates";
import { supabase } from "../../lib/supabase";
import { C, SERIF } from "../../lib/theme";
import { Button, Divider, Err, Field, Group, Row } from "../../components/ui";
import { callApi } from "../../lib/api";
import LanguageChips from "../../components/LanguageChips";
import { APP_BUILD } from "../../lib/version";

const web = (p: string) => Linking.openURL(`https://nurtche.com${p}`);

export default function Account() {
  const router = useRouter();
  const [uid, setUid] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [giver, setGiver] = useState(false);
  const [edit, setEdit] = useState(false);
  const [langs, setLangs] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [upd, setUpd] = useState("");

  useFocusEffect(useCallback(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const u = s.session?.user;
      if (!u) return;
      setUid(u.id); setEmail(u.email ?? "");
      const [{ data: p }, { data: a }, { data: g }] = await Promise.all([
        supabase.from("profiles").select("full_name, languages").eq("id", u.id).maybeSingle(),
        supabase.from("user_private").select("phone").eq("id", u.id).maybeSingle(),
        supabase.from("provider_profiles").select("photo_url").eq("id", u.id).maybeSingle(),
      ]);
      setName(p?.full_name ?? ""); setLangs((p as { languages?: string[] | null } | null)?.languages ?? []); setPhone(a?.phone ?? ""); setPhoto(g?.photo_url ?? null); setGiver(!!g);
    })();
  }, []));

  async function save() {
    setError(""); setBusy(true);
    const ph = phone.trim();
    const { error: e2 } = await supabase.from("user_private").upsert({ id: uid, phone: ph }, { onConflict: "id" });
    const { error: e1 } = await supabase.from("profiles").update({ full_name: name.trim(), phone: ph, languages: langs }).eq("id", uid);
    setBusy(false);
    if (e1 || e2) return setError("We couldn't save. Please try again.");
    setEdit(false);
  }
  async function checkUpdate() {
    setUpd("Checking…");
    try {
      try {
        const r = await fetch("https://nurtche.com/api/app-version", { headers: { "Cache-Control": "no-cache" } });
        const j = (await r.json()) as { latest: number; url: string };
        if (j.latest > APP_BUILD) {
          setUpd("A new version is ready.");
          return Alert.alert("New version ready", "Download it, then tap Install. Your data stays.", [{ text: "Later", style: "cancel" }, { text: "Download", onPress: () => Linking.openURL(j.url) }]);
        }
      } catch {}
      const u = await Updates.checkForUpdateAsync();
      if (!u.isAvailable) return setUpd("You have the latest version.");
      setUpd("Downloading…");
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    } catch (e) { setUpd(`Could not check: ${e instanceof Error ? e.message : "unknown error"}`); }
  }
  const logout = () => Alert.alert("Log out?", "", [{ text: "Cancel", style: "cancel" }, { text: "Log out", style: "destructive", onPress: () => supabase.auth.signOut({ scope: "local" }) }]);
  const removeAccount = () => Alert.alert(
    "Delete your account?",
    "This erases your profile, saved cards and messages. It can't be undone.",
    [{ text: "Keep my account", style: "cancel" }, { text: "Delete", style: "destructive", onPress: async () => {
      const r = await callApi("/api/account/delete");
      if (!r.ok) return Alert.alert("Could not delete", r.data.error ?? "Please try again.");
      await supabase.auth.signOut();
    } }],
  );
  const initial = (name || email || "?").trim()[0]?.toUpperCase();

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 20 }}>
        {photo ? <Image source={{ uri: photo }} style={{ width: 64, height: 64, borderRadius: 32 }} /> : (
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.greenSoft, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontFamily: SERIF, fontSize: 28, color: C.green }}>{initial}</Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: SERIF, fontSize: 24, color: C.text }}>{name || "Your account"}</Text>
          <Text style={{ color: C.muted }}>{email}</Text>
        </View>
      </View>

      <Group>
        <Row icon="person-outline" label="Profile" hint="Name and phone" onPress={() => setEdit(true)} />
        <Divider />
        <Row icon="calendar-outline" label="My bookings" onPress={() => router.push("/(tabs)/bookings")} />
        <Divider />
        <Row icon="chatbubble-ellipses-outline" label="Messages" onPress={() => router.push("/(tabs)/messages")} />
        <Divider />
        <Row icon="card-outline" label="Payment" hint="Saved cards and receipts" onPress={() => web("/settings/payment")} />
        <Divider />
        <Row icon="lock-closed-outline" label="Security" hint="Password and sign-in" onPress={() => web("/settings/security")} />
      </Group>

      <Group>
        {giver
          ? <Row icon="briefcase-outline" label="Caregiver dashboard" hint="Requests, earnings, profile" onPress={() => router.push("/(tabs)/work")} />
          : <Row icon="heart-outline" label="Become a caregiver" hint="Earn by helping neighbours" onPress={() => web("/become-caregiver")} />}
        <Divider />
        <Row icon="gift-outline" label="Refer a friend" hint="Earn rewards" onPress={() => web("/dashboard/affiliate")} />
      </Group>

      <Group>
        <Row icon="help-circle-outline" label="Help and FAQ" onPress={() => web("/faq")} />
        <Divider />
        <Row icon="mail-outline" label="Contact us" onPress={() => web("/contact")} />
        <Divider />
        <Row icon="document-text-outline" label="Terms and privacy" onPress={() => web("/terms")} />
        <Divider />
        <Row icon="cloud-download-outline" label="Check for updates" hint={upd || `Version 1.0 (build ${APP_BUILD})`} onPress={checkUpdate} />
      </Group>

      <Group>
        <Row icon="log-out-outline" label="Log out" danger onPress={logout} />
        <Divider />
        <Row icon="trash-outline" label="Delete my account" danger onPress={removeAccount} />
      </Group>

      <Pressable onPress={checkUpdate} style={{ alignItems: "center", paddingVertical: 6 }}>
        <Text style={{ color: C.muted, fontSize: 12 }}>Nurtche · tap to check for updates</Text>
        <Text style={{ color: C.muted, fontSize: 11, marginTop: 2 }}>
          {Updates.channel ?? "no channel"} · {Updates.runtimeVersion ?? "?"} · {Updates.isEmbeddedLaunch ? "built-in version" : `update ${String(Updates.updateId ?? "").slice(0, 8)}`}
        </Text>
        {upd ? <Text style={{ color: C.text, fontSize: 12, marginTop: 4 }}>{upd}</Text> : null}
      </Pressable>

      <Modal visible={edit} animationType="slide" transparent onRequestClose={() => setEdit(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,.35)" }} onPress={() => setEdit(false)} />
        <View style={{ backgroundColor: C.bg, padding: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
          <Text style={{ fontFamily: SERIF, fontSize: 24, color: C.text, marginBottom: 14 }}>Your profile</Text>
          <Field label="Full name" value={name} onChangeText={setName} />
          <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Text style={{ fontWeight: "700", color: C.text, marginBottom: 6 }}>Languages I speak</Text>
          <LanguageChips value={langs} onChange={setLangs} />
          <Err text={error} />
          <Button title="Save" onPress={save} busy={busy} />
          <View style={{ height: 8 }} />
          <Button title="Close" kind="line" onPress={() => setEdit(false)} />
        </View>
      </Modal>
    </ScrollView>
  );
}
