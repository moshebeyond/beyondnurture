"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { safeNext } from "@/lib/redirect";

// Remembers the last normal page visited, so logging in or signing up can bring the person back to it.
export default function LastPage() {
  const path = usePathname();
  useEffect(() => {
    const here = safeNext(path + window.location.search);
    if (here && !path.startsWith("/forgot-password") && !path.startsWith("/reset")) {
      try { localStorage.setItem("bn:last", here); } catch {}
    }
  }, [path]);
  return null;
}
