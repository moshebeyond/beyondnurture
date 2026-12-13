import type { Service } from "@/lib/supabase";

// How many children / pets / people the care is for. Housekeeping has no head count.
const NOUN: Partial<Record<Service, [string, string]>> = { child: ["child", "children"], pet: ["pet", "pets"], senior: ["person", "people"] };

export const hasCount = (s: Service) => s !== "house";
export const countNoun = (s: Service, n: number) => (NOUN[s] ?? ["one", "ones"])[n === 1 ? 0 : 1];
export const countLabel = (s: Service) => (s === "child" ? "How many children?" : s === "pet" ? "How many pets?" : "How many people?");
// Hourly price for n: the base rate covers the first `included`, each one beyond that adds extra_rate.
export const ratePerHour = (base: number, extra: number, n: number, included = 1) => Number(base) + Math.max(0, n - Math.max(1, included)) * Number(extra || 0);
export const usdRate = (v: number) => `$${Number.isInteger(v) ? v : v.toFixed(2)}`;
