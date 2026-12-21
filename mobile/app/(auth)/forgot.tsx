import { useState } from "react";
import { ScrollView, Text, Pressable } from "react-native";
import { Link } from "expo-router";
import { supabase } from "../../lib/supabase";
import { C } from "../../lib/theme";
import { Button, Err, Field } from "../../components/ui";

export default function Forgot() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function go() {
    setError(""); setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: "https://nurtche.com/reset-password" });
    setBusy(false);
    if (err) return setError("We couldn't send the email. Please try again.");
    setDone(true);
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 100 }} style={{ backgroundColor: C.bg }}>
      <Text style={{ fontSize: 26, fontWeight: "800", color: C.text, marginBottom: 8 }}>Reset your password</Text>
      {done ? <Text style={{ color: C.muted }}>If that email has an account, a reset link is on its way. Open it on your phone to choose a new password.</Text> : (<>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <Err text={error} />
        <Button title="Send reset link" onPress={go} busy={busy} />
      </>)}
      <Link href="/(auth)/login" asChild><Pressable style={{ marginTop: 20 }}><Text style={{ color: C.green, textAlign: "center", fontWeight: "700" }}>Back to log in</Text></Pressable></Link>
    </ScrollView>
  );
}
