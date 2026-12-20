import type { CapacitorConfig } from "@capacitor/cli";

// Native shell for the Nurtche web app. The app loads the live site, so every
// website update reaches the iPhone and Android apps without a new store release.
const config: CapacitorConfig = {
  appId: "com.nurtche.app",
  appName: "Nurtche",
  webDir: "mobile-www",
  server: {
    url: "https://nurtche.com",
    cleartext: false,
    allowNavigation: ["nurtche.com", "*.nurtche.com", "*.stripe.com", "checkout.stripe.com", "connect.stripe.com", "*.supabase.co", "accounts.google.com"],
  },
  ios: { contentInset: "automatic", backgroundColor: "#ffffff" },
  android: { backgroundColor: "#ffffff", allowMixedContent: false },
  plugins: { SplashScreen: { launchShowDuration: 800, backgroundColor: "#ffffff" } },
};

export default config;
