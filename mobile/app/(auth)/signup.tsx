import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text } from "react-native";
import { Link } from "expo-router";
import { supabase } from "../../lib/supabase";
import { C } from "../../lib/theme";
import { Err, Field } from "../../components/ui";
import { AuthTabs, GreenButton } from "../../components/AuthTabs";

export default function Signup() {
  const [f, setF] = useState({ name: "", email: "", phone: "", street: "", city: "", state: "", zip: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  async function go() {
    setError("");
    if (!f.name.trim() || !f.email.trim()) return setError("Please enter your name and email.");
    if (f.password.length < 8) return setError("Password must be at least 8 characters.");
    if (!/^\d{5}$/.test(f.zip.trim())) return setError("Please enter a 5-digit ZIP code.");
    setBusy(true);
    const { data, error: err } = await supabase.auth.signUp({
      email: f.email.trim().toLowerCase(),
      password: f.password,
      options: { data: { role: "customer", full_name: f.name.trim(), phone: f.phone.trim(), street: f.street.trim(), city: f.city.trim(), state: f.state.trim().toUpperCase(), zip: f.zip.trim() } },
    });
    setBusy(false);
    if (err) return setError(err.message);
    if (data.user && data.user.identities && data.user.identities.length === 0) return setError("An account with this email already exists. Please log in.");
    if (!data.session) setSent(true);
  }
  if (sent) return <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 120 }}><Text style={{ fontSize: 24, fontWeight: "800", color: C.text }}>Check your email</Text><Text style={{ color: C.muted, marginTop: 10 }}>We sent a link to confirm your email. Open it, then come back and log in.</Text><Link href="/(auth)/login" asChild><Pressable style={{ marginTop: 20 }}><Text style={{ color: C.green, fontWeight: "700" }}>Back to log in</Text></Pressable></Link></ScrollView>;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 56, maxWidth: 560, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <AuthTabs active="signup" />
        <Text style={{ fontSize: 36, fontWeight: "800", color: C.text, marginBottom: 10 }}>Create your account</Text>
        <Text style={{ color: C.muted, fontSize: 17, marginBottom: 20 }}>One account for everything. Book care any time, and become a caregiver later from the menu if you want to give care too.</Text>
        <Field label="Full name" value={f.name} onChangeText={set("name")} autoComplete="name" />
        <Field label="Email" value={f.email} onChangeText={set("email")} autoCapitalize="none" keyboardType="email-address" />
        <Field label="Password" value={f.password} onChangeText={set("password")} secureTextEntry />
        <Field label="Phone number" value={f.phone} onChangeText={set("phone")} keyboardType="phone-pad" />
        <Field label="Street address" value={f.street} onChangeText={set("street")} />
        <Field label="City" value={f.city} onChangeText={set("city")} />
        <Field label="State (2 letters)" value={f.state} onChangeText={set("state")} autoCapitalize="characters" maxLength={2} />
        <Field label="ZIP code" value={f.zip} onChangeText={set("zip")} keyboardType="number-pad" maxLength={5} />
        <Err text={error} />
        <GreenButton title="Create account" onPress={go} busy={busy} />
        <Text style={{ color: C.muted, fontSize: 12, marginTop: 12, textAlign: "center" }}>By continuing you agree to the Terms and Privacy Policy at nurtche.com.</Text>
        <Link href="/(auth)/login" asChild><Pressable style={{ marginTop: 14 }}><Text style={{ color: C.green, textAlign: "center", fontWeight: "700" }}>I already have an account</Text></Pressable></Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
