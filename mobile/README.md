# Nurtche app (iPhone + Android)

React Native (Expo, expo-router). It talks to the same Supabase project and `https://nurtche.com/api/*` routes as the website.

- Config lives in `.env` (public values only): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_URL`.
- Run on a phone: `npm i && npx expo start` (Expo Go for a quick look; payments and push need a development build).
- Store builds: `npm i -g eas-cli`, `eas login`, `eas init` (sets `extra.eas.projectId` in app.json), then `eas build -p ios` / `eas build -p android` and `eas submit`.
- Needs: Apple Developer account ($99/yr), Google Play account ($25 once), Expo account (free).

Status: phase 1 (sign in, find care, caregiver profile, messages, bookings with accept/cancel/complete, alerts, account).
Next: native booking + Stripe cards, caregiver dashboard (listings, hours, auto-accept, earnings, payouts), reviews, referrals/rewards, video/photo upload, push notifications.
