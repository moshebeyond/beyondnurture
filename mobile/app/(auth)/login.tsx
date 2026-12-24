import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, Pressable } from "react-native";
import { Link } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../../lib/supabase";
import { C } from "../../lib/theme";
import { Err, Field } from "../../components/ui";
import { AuthTabs, CheckBox, GreenButton } from "../../components/AuthTabs";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [stay, setStay] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { AsyncStorage.getItem("email").then((e) => e && setEmail(e)); }, []);

  async function go() {
    setError(""); setBusy(true);
    const em = email.trim().toLowerCase();
    const { error: err } = await supabase.auth.signInWithPassword({ email: em, password });
    setBusy(false);
    if (err) return setError("Wrong email or password, or your email isn't confirmed yet.");
    if (remember) AsyncStorage.setItem("email", em); else AsyncStorage.removeItem("email");
    await AsyncStorage.setItem("stay_signed_in", stay ? "1" : "0");
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 56, maxWidth: 560, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <AuthTabs active="login" />
        <Text style={{ fontSize: 36, fontWeight: "800", color: C.text, marginBottom: 18 }}>Log in</Text>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        <CheckBox on={stay} onPress={() => { setStay(!stay); setRemember(!stay); }} label="Remember me on this device" />
        <Err text={error} />
        <GreenButton title="Log in" onPress={go} busy={busy} />
        <Link href="/(auth)/forgot" asChild><Pressable style={{ marginTop: 16 }}><Text style={{ color: C.text, textAlign: "center", fontSize: 17, textDecorationLine: "underline" }}>Forgot password?</Text></Pressable></Link>
        <Link href="/(auth)/signup" asChild><Pressable style={{ marginTop: 14 }}><Text style={{ color: C.text, textAlign: "center" }}>New here? <Text style={{ color: C.green, fontWeight: "700" }}>Create an account</Text></Text></Pressable></Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
