"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";

// Reports each page the visitor opens, for the admin Traffic tab.
export default function Track() {
  const path = usePathname();
  useEffect(() => {
    if (path.startsWith("/admin")) return;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      fetch("/api/track", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session?.access_token ?? ""}` }, body: JSON.stringify({ path, ref: document.referrer }) }).catch(() => {});
    })();
  }, [path]);
  return null;
}
