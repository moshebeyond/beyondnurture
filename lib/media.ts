export const BADGES: Record<string, string> = {
  cpr: "CPR certified",
  first_aid: "First aid certified",
  pet_first_aid: "Pet first aid certified",
  pet_cpr: "Pet CPR certified",
  childcare: "Childcare training",
  senior_care: "Senior care training",
  nursing: "Nursing license (CNA, LPN, RN)",
  education: "Teaching or early education",
  other: "Other certificate",
};
export const VIDEO_MAX = 50 * 1024 * 1024;
export const CERT_MAX = 10 * 1024 * 1024;
export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
export const CERT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const badgeName = (type: string | null, label: string | null) => (type === "other" && label ? label : BADGES[type ?? ""] ?? label ?? "Badge");
