"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { loadConnectAndInitialize } from "@stripe/connect-js";
import { ConnectComponentsProvider, ConnectAccountOnboarding } from "@stripe/react-connect-js";
import SiteNav from "../../SiteNav";
import { supabase } from "@/lib/supabase";

const pk = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

async function fetchSecret(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch("/api/stripe/connect/session", { method: "POST", headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.client_secret) throw new Error(j.error ?? "Payout setup is not available right now.");
  return j.client_secret as string;
}

export default function PayoutSetup() {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [ready, setReady] = useState(false);
  const instance = useMemo(
    () =>
      loadConnectAndInitialize({
        publishableKey: pk,
        fetchClientSecret: fetchSecret,
        appearance: { variables: { colorPrimary: "#107C65", fontFamily: "system-ui, sans-serif", borderRadius: "12px" } },
      }),
    [],
  );
  useEffect(() => {
    fetchSecret().then(() => setReady(true)).catch((e) => setErr((e as Error).message));
  }, []);

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="text-3xl font-medium" style={{ fontFamily: "var(--font-display), serif" }}>Set up your payouts</h1>
        <p className="mt-2 text-[#5B6B5F]">Add your bank account so you can get paid. This takes about 5 minutes and is handled securely by our payment partner.</p>
        {err && <p className="mt-6 rounded-lg bg-[#FDECEA] p-4 text-[#B3261E]">{err}</p>}
        {ready && (
          <div className="mt-6">
            <ConnectComponentsProvider connectInstance={instance}>
              <ConnectAccountOnboarding onExit={() => router.push("/dashboard?view=caregiver&connect=done")} />
            </ConnectComponentsProvider>
          </div>
        )}
      </section>
    </main>
  );
}
