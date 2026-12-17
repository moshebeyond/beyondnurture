// Public reliability label for a caregiver, from how many bookings they accepted and how many they later cancelled.
export type Reliability = { text: string; tone: "good" | "warn" } | null;

export function reliability(accepted?: number | null, cancels?: number | null): Reliability {
  const a = Number(accepted ?? 0), c = Number(cancels ?? 0);
  if (c > 0) return { text: `Cancelled ${c} of ${a} accepted booking${a === 1 ? "" : "s"}`, tone: "warn" };
  if (a >= 3) return { text: `Reliable · ${a} bookings, none cancelled`, tone: "good" };
  return null;
}

// Caregivers who cancel often are listed after the others.
export function cancelRate(accepted?: number | null, cancels?: number | null) {
  const a = Number(accepted ?? 0), c = Number(cancels ?? 0);
  return a > 0 ? c / a : 0;
}
