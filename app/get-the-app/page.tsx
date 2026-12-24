import type { Metadata } from "next";
import SiteNav from "../SiteNav";
import { APP_RELEASE } from "@/lib/appRelease";

export const metadata: Metadata = { title: "Get the Nurtche app", description: "Download the Nurtche app for Android, or use Nurtche in your phone's browser." };

const steps: [string, string][] = [
  ["Tap Download", "The file is saved to your phone, usually in Downloads. Your phone may say this type of file can harm your device. That is the standard message for any app that does not come from the Play Store."],
  ["Open the file", "Tap the notification when it finishes, or open Files and tap nurtche.apk."],
  ["Allow the install", "If Android asks, tap Settings and turn on Allow from this source for your browser, then go back."],
  ["Tap Install", "If Play Protect asks, tap More details, then Install anyway. Then tap Open."],
];

export default function GetTheApp() {
  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="text-4xl font-extrabold">Get the Nurtche app</h1>
        <p className="mt-3 text-lg text-[#5B6B5F]">Find and book care, message caregivers and manage your bookings, all from your phone.</p>

        <div className="mt-8 rounded-3xl border border-[#BFD3C7] bg-white p-7">
          <h2 className="font-display text-3xl">Android</h2>
          <p className="mt-1 text-[#5B6B5F]">Version {APP_RELEASE.versionLabel}. Updates show up inside the app with an Update button.</p>
          <a href={APP_RELEASE.url} download className="mt-5 inline-block rounded-full bg-[#E0662F] px-10 py-4 text-xl font-bold text-white">Download for Android</a>
          <ol className="mt-7 grid gap-4">
            {steps.map(([t, d], i) => (
              <li key={t} className="flex gap-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#107C65] font-bold text-white">{i + 1}</span>
                <span><b>{t}.</b> <span className="text-[#44544A]">{d}</span></span>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-6 rounded-3xl border border-[#D9DFCB] bg-white p-7">
          <h2 className="font-display text-3xl">iPhone</h2>
          <p className="mt-1 text-[#44544A]">The App Store version is coming soon. Until then, use Nurtche in Safari and add it to your home screen: tap the Share button, then Add to Home Screen.</p>
          <a href="/providers" className="mt-4 inline-block rounded-full border border-[#107C65] px-6 py-3 font-semibold text-[#107C65]">Open Nurtche in your browser</a>
        </div>
      </section>
    </main>
  );
}
