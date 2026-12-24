import { supabase } from "./supabase";

const BASE = process.env.EXPO_PUBLIC_API_URL ?? "https://nurtche.com";

// Calls the same Nurtche server routes the website uses (payments, accepting, cancelling...).
export async function callApi<T = Record<string, unknown>>(path: string, body?: unknown): Promise<{ ok: boolean; data: T & { error?: string } }> {
  const { data: s } = await supabase.auth.getSession();
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session?.access_token ?? ""}` },
      body: JSON.stringify(body ?? {}),
    });
    const data = await res.json().catch(() => ({ error: "Something went wrong." }));
    // The server no longer accepts this login (for example it was ended on another device): go back to the login screen.
    if (res.status === 401 && s.session) { await supabase.auth.signOut({ scope: "local" }); return { ok: false, data: { error: "Your login expired. Please log in again." } as T & { error?: string } }; }
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: { error: "No connection. Please try again." } as T & { error?: string } };
  }
}
