import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export const SERVICES = {
  pet: "Pet care",
  house: "House care",
  child: "Child care",
  senior: "Elderly care",
} as const;

export type Service = keyof typeof SERVICES;

// Categories open for signup at launch
export const LAUNCH_SERVICES: Service[] = ["pet", "house", "child", "senior"];
