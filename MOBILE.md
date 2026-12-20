# Nurtche mobile apps (iPhone + Android)

The apps are a Capacitor shell (`capacitor.config.ts`) that loads https://nurtche.com,
so website updates reach the apps without a new store release.

- Android: open `android/` in Android Studio, then Build > Generate Signed Bundle (AAB) and upload to Google Play Console ($25 one-time account).
- iPhone: on a Mac run `npm i && npx cap sync ios && npx cap open ios`, set the Team (Apple Developer account, $99/year), then Product > Archive and upload to App Store Connect.
- Icons/splash: replace files in `assets/` and run `npx capacitor-assets generate --iconBackgroundColor '#ffffff'`.
- App ID: `com.nurtche.app`.
- Apple rejects apps that are only a website (Guideline 4.2). Before submitting, add native features (push notifications, camera for profile and video, share).
