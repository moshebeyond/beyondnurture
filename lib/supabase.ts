import { createClient } from "@supabase/supabase-js";

// "Remember me": by default the login lasts on this device. If the person turned it off, the login
// lives in sessionStorage instead, so it ends when they close the browser tab or window.
const TEMP = "bn:session-only";
const authStorage = {
  getItem: (k: string) => {
    if (typeof window === "undefined") return null;
    return window.sessionStorage.getItem(k) ?? window.localStorage.getItem(k);
  },
  setItem: (k: string, v: string) => {
    if (typeof window === "undefined") return;
    if (window.sessionStorage.getItem(TEMP) === "1") { window.sessionStorage.setItem(k, v); window.localStorage.removeItem(k); }
    else { window.localStorage.setItem(k, v); window.sessionStorage.removeItem(k); }
  },
  removeItem: (k: string) => {
    if (typeof window === "undefined") return;
    window.sessionStorage.removeItem(k);
    window.localStorage.removeItem(k);
  },
};

export function setRememberMe(remember: boolean) {
  if (typeof window === "undefined") return;
  if (remember) window.sessionStorage.removeItem(TEMP);
  else window.sessionStorage.setItem(TEMP, "1");
}

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { auth: { storage: authStorage } },
);

export const SERVICES = {
  pet: "Pet sitting",
  house: "Housekeeping",
  child: "Babysitting",
  senior: "Senior assistance",
} as const;

export type Service = keyof typeof SERVICES;

// Categories open for signup at launch
export const LAUNCH_SERVICES: Service[] = ["pet", "house", "child", "senior"];
