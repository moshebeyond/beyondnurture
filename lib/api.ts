import { supabase } from "@/lib/supabase";

export async function callApi<T = Record<string, unknown>>(path: string, body?: unknown): Promise<{ ok: boolean; data: T & { error?: string } }> {
  const { data: s } = await supabase.auth.getSession();
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session?.access_token ?? ""}` },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({ error: "Something went wrong." }));
  return { ok: res.ok, data };
}
