import { useCallback, useState } from "react";
import { Alert, Linking, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { supabase } from "../../lib/supabase";
import { C } from "../../lib/theme";
import { Button, Card, Err, Field } from "../../components/ui";

export default function Account() {
  const [uid, setUid] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useFocusEffect(useCallback(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const u = s.session?.user;
      if (!u) return;
      setUid(u.id); setEmail(u.email ?? "");
      const { data: p } = await supabase.from("profiles").select("full_name").eq("id", u.id).maybeSingle();
      const { data: a } = await supabase.from("user_private").select("phone").eq("id", u.id).maybeSingle();
      setName(p?.full_name ?? ""); setPhone(a?.phone ?? "");
    })();
  }, []));

  async function save() {
    setMsg(""); setError(""); setBusy(true);
    const ph = phone.trim();
    const { error: e2 } = await supabase.from("user_private").upsert({ id: uid, phone: ph }, { onConflict: "id" });
    const { error: e1 } = await supabase.from("profiles").update({ full_name: name.trim(), phone: ph }).eq("id", uid);
    setBusy(false);
    if (e1 || e2) return setError("We couldn't save. Please try again.");
    setMsg("Saved.");
  }
  const logout = () => Alert.alert("Log out?", "", [{ text: "Cancel", style: "cancel" }, { text: "Log out", style: "destructive", onPress: () => supabase.auth.signOut() }]);

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Card>
        <Text style={{ color: C.muted, marginBottom: 10 }}>{email}</Text>
        <Field label="Full name" value={name} onChangeText={setName} />
        <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Err text={error} />
        {msg ? <Text style={{ color: C.green, marginBottom: 8, fontWeight: "600" }}>{msg}</Text> : null}
        <Button title="Save" onPress={save} busy={busy} />
      </Card>
      <Card>
        <Text style={{ fontWeight: "700", color: C.text, marginBottom: 10 }}>Help and legal</Text>
        <View style={{ gap: 8 }}>
          <Button title="Contact us" kind="line" onPress={() => Linking.openURL("https://nurtche.com/contact")} />
          <Button title="Terms" kind="line" onPress={() => Linking.openURL("https://nurtche.com/terms")} />
          <Button title="Privacy policy" kind="line" onPress={() => Linking.openURL("https://nurtche.com/privacy")} />
        </View>
      </Card>
      <Button title="Log out" kind="line" onPress={logout} />
    </ScrollView>
  );
}
