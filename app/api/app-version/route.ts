import { NextResponse } from "next/server";

// The newest Android app build. When a new app file is released, raise `latest` and point `url` at the new file.
// The app compares its own build number to this and shows an "Update" banner when it is older.
const LATEST = {
  latest: 3,
  required: false,
  // Interim link to the build from the Expo build service (expires Jan 7 2027); move to nurtche.com/downloads/nurtche.apk once hosted.
  url: "https://expo.dev/artifacts/eas/6G2qbQjq7I_CpVa9JXhbCzGCObPns76w14NED-V7zoI.apk",
  notes: "New: booking review, care options, search by options, and more.",
};

export async function GET() {
  return NextResponse.json(LATEST, { headers: { "Cache-Control": "no-store" } });
}
