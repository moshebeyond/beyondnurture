import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useRouter, Stack } from "expo-router";
import { ConnectAccountOnboarding, ConnectComponentsProvider, loadConnectAndInitialize } from "@stripe/stripe-react-native";
import { callApi } from "../lib/api";
import { C } from "../lib/theme";
import { Button } from "../components/ui";

// Payout setup that runs inside Nurtche. Stripe only collects the required ID and bank details.
export default function PayoutSetup() {
  const router = useRouter();
  const [err, setErr] = useState("");
  const instance = useMemo(
    () =>
      loadConnectAndInitialize({
        publishableKey: process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "",
        fetchClientSecret: async () => {
          const r = await callApi<{ client_secret?: string }>("/api/stripe/connect/session");
          if (!r.ok || !r.data.client_secret) {
            const m = r.data.error ?? "Payout setup is not available right now. Please try again.";
            setErr(m);
            throw new Error(m);
          }
          return r.data.client_secret;
        },
        appearance: { variables: { colorPrimary: C.green } },
      }),
    [],
  );
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: "Set up payouts" }} />
      {err ? (
        <View style={{ padding: 20, gap: 12 }}>
          <Text style={{ color: "#B3261E", fontSize: 16 }}>{err}</Text>
          <Button title="Back" onPress={() => router.back()} />
        </View>
      ) : (
        <ConnectComponentsProvider connectInstance={instance}>
          <ConnectAccountOnboarding
            title="Set up your payouts"
            fullTermsOfServiceUrl="https://stripe.com/connect-account/legal/full"
            recipientTermsOfServiceUrl="https://stripe.com/connect-account/legal/recipient"
            privacyPolicyUrl="https://nurtche.com/privacy"
            onExit={() => router.back()}
          />
        </ConnectComponentsProvider>
      )}
    </View>
  );
}
