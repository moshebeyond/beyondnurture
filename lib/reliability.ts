// Public reliability label for a caregiver, from how many bookings they accepted and how many they later cancelled.
export type Reliability = { text: string; tone: "good" | "warn" } | null;

export function reliability(accepted?: number | null, cancels?: number | null): Reliability {
  const a = Number(accepted ?? 0), c = Number(cancels ?? 0);
  if (c > 0) return { text: `${c} of ${a} booking${a === 1 ? "" : "s"} cancelled`, tone: "warn" };
  if (a >= 3) return { text: `Reliable · ${a} bookings, no cancellations`, tone: "good" };
  return null;
}

// Caregivers who cancel often are listed after the others.
export function cancelRate(accepted?: number | null, cancels?: number | null) {
  const a = Number(accepted ?? 0), c = Number(cancels ?? 0);
  return a > 0 ? c / a : 0;
}

// Tiny stats line shown next to the star rating: "2/4 cancelled · 0% answered".
export function statTags(accepted?: number | null, cancels?: number | null, responseRate?: number | null) {
  const a = Number(accepted ?? 0), c = Number(cancels ?? 0);
  const out: { text: string; bad: boolean }[] = [];
  if (a > 0) out.push({ text: `${c}/${a} cancelled`, bad: c > 0 });
  if (responseRate != null) out.push({ text: `${responseRate}% answered`, bad: Number(responseRate) < 50 });
  return out;
}
