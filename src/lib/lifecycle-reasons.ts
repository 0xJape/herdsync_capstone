export const deathReasons = [
  { value: "illness", label: "Illness or disease" },
  { value: "injury", label: "Injury or accident" },
  { value: "unknown", label: "Unknown cause" },
  { value: "other", label: "Other" },
] as const;

export const neonatalDeathReasons = [
  { value: "birth_complications", label: "Birth complications" },
  { value: "weakness", label: "Weakness or failure to thrive" },
  { value: "illness", label: "Illness or disease" },
  { value: "unknown", label: "Unknown cause" },
  { value: "other", label: "Other" },
] as const;

export const slaughterReasons = [
  { value: "meat_production", label: "Meat production" },
  { value: "herd_management", label: "Herd management" },
  { value: "veterinary_recommendation", label: "Veterinary recommendation" },
  { value: "other", label: "Other" },
] as const;

export function lifecycleReasonOptions(action: string): readonly { value: string; label: string }[] {
  if (action === "deceased") return deathReasons;
  if (action === "neonatal_death") return neonatalDeathReasons;
  if (action === "slaughtered") return slaughterReasons;
  return [];
}
