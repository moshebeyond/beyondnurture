import { NextResponse } from "next/server";
import { APP_RELEASE } from "@/lib/appRelease";

// The app compares its own build number to this and shows an "Update now" banner when it is older.
export async function GET() {
  return NextResponse.json({ latest: APP_RELEASE.build, required: false, url: APP_RELEASE.url, notes: APP_RELEASE.notes }, { headers: { "Cache-Control": "no-store" } });
}
