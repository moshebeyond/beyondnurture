import type { Service } from "@/lib/supabase";

export type OptCategory = "pet_type" | "pet_service" | "care_type" | "age_group";
export type ListingOption = { id: string; listing_id: string; category: OptCategory; label: string; extra_hourly: number };

export const CATEGORY_TITLE: Record<OptCategory, string> = {
  pet_type: "Types of pets you care for",
  pet_service: "Pet services you offer",
  care_type: "Types of senior care you offer",
  age_group: "Ages you work with",
};
export const CATEGORY_ASK: Record<OptCategory, string> = {
  pet_type: "What kind of pet?",
  pet_service: "What do you need?",
  care_type: "What kind of care?",
  age_group: "Age",
};

// Which categories each service has, and some one-tap starting choices.
export const SERVICE_CATEGORIES: Partial<Record<Service, OptCategory[]>> = {
  pet: ["pet_type", "pet_service"],
  senior: ["care_type", "age_group"],
  child: ["age_group"],
};
export const PRESETS: Record<string, string[]> = {
  pet_type: ["Dog", "Cat", "Bird", "Fish", "Rabbit", "Guinea pig or hamster", "Reptile"],
  pet_service: ["Dog walking", "Drop-in visit", "Overnight in your home", "Overnight in my home", "Medication or injections", "Grooming"],
  care_type: ["Companionship", "Personal care", "Meal preparation", "Errands and transport", "Medication reminders", "Dementia care", "Overnight care"],
  "age_group:senior": ["18 to 39", "40 to 64", "65 to 74", "75 to 84", "85 and over"],
  "age_group:child": ["Infant (0 to 1)", "Toddler (1 to 3)", "Preschool (3 to 5)", "School age (6 to 12)", "Teen (13 and up)"],
};
export const presetsFor = (cat: OptCategory, service: Service) => (cat === "age_group" ? PRESETS[`age_group:${service}`] : PRESETS[cat]) ?? [];
