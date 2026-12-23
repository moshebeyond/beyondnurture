import { useEffect, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, ScrollView, Switch, Text, View, Pressable } from "react-native";
import { Link } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../../lib/supabase";
import { C } from "../../lib/theme";
import { Button, Err, Field } from "../../components/ui";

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
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 64 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", marginBottom: 6 }}>
          <Image source={require("../../assets/logo-mark.png")} style={{ width: 30, height: 30 }} resizeMode="contain" />
          <Text style={{ fontSize: 26, fontWeight: "800", color: C.green, marginLeft: 8, letterSpacing: -0.3 }}>Nurtche</Text>
        </View>
        <Text style={{ color: C.muted, textAlign: "center", marginBottom: 26 }}>Care, close to home</Text>
        <Text style={{ fontSize: 24, fontWeight: "800", color: C.text, marginBottom: 14 }}>Log in</Text>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 16 }}>
          <Switch value={remember} onValueChange={setRemember} trackColor={{ true: C.green }} />
          <Text style={{ marginLeft: 8, color: C.text }}>Remember my email</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 16 }}>
          <Switch value={stay} onValueChange={setStay} trackColor={{ true: C.green }} />
          <Text style={{ marginLeft: 8, color: C.text }}>Stay signed in</Text>
        </View>
        <Err text={error} />
        <Button title="Log in" onPress={go} busy={busy} />
        <Link href="/(auth)/forgot" asChild><Pressable style={{ marginTop: 16 }}><Text style={{ color: C.green, textAlign: "center", fontWeight: "600" }}>Forgot password?</Text></Pressable></Link>
        <Link href="/(auth)/signup" asChild><Pressable style={{ marginTop: 14 }}><Text style={{ color: C.text, textAlign: "center" }}>New here? <Text style={{ color: C.green, fontWeight: "700" }}>Create an account</Text></Text></Pressable></Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
