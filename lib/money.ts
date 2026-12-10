// Where a caregiver's money is, job by job. Shared by the dashboard summary and the transactions page.
export type MoneyStage = "upcoming" | "started" | "onHold" | "available" | "paidOut";

export type MoneyJob = {
  id: string;
  starts_at: string;
  hours: number;
  status: string;
  payment_status: string | null;
  release_after?: string | null;
  amount_cents: number | null;
  fee_cents: number | null;
  customer?: { full_name: string } | null;
};

export const STAGES: { key: MoneyStage; title: string; note: string; dot: string }[] = [
  { key: "available", title: "Available", note: "Job complete. Ready to be sent to your payout account.", dot: "bg-[#2E9E7E]" },
  { key: "onHold", title: "On hold", note: "Job complete. Waiting out the safety hold for new customers.", dot: "bg-[#E0A23A]" },
  { key: "started", title: "Pending", note: "The job has started but is not marked complete yet.", dot: "bg-[#8A63D2]" },
  { key: "upcoming", title: "Upcoming", note: "Booked and paid by the customer. Not started yet.", dot: "bg-[#4A90C8]" },
  { key: "paidOut", title: "Sent to your account", note: "Transferred to your payout account. Stripe then pays it out to your bank.", dot: "bg-[#9AA59E]" },
];

// Money you can still earn (not done yet) and money that is yours.
export const NOT_EARNED_YET: MoneyStage[] = ["upcoming", "started"];

export function stageOf(b: MoneyJob, now: number): MoneyStage | null {
  if (b.status === "completed" && b.payment_status === "released") return "paidOut";
  if (b.payment_status !== "paid") return null;
  if (b.status === "confirmed") return new Date(b.starts_at).getTime() > now ? "upcoming" : "started";
  if (b.status === "completed") return b.release_after && new Date(b.release_after).getTime() > now ? "onHold" : "available";
  return null;
}

export const net = (b: MoneyJob) => Math.max(0, (b.amount_cents ?? 0) - (b.fee_cents ?? 0));
export const sumNet = (list: MoneyJob[]) => list.reduce((t, b) => t + net(b), 0);
export const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
