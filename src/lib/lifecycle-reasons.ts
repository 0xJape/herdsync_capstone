export const NEONATAL_DEATH_DAYS = 28;

export function neonatalDeathCutoff(birthDate: string) {
  const born = new Date(`${birthDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(born.getTime())) return "";
  born.setUTCDate(born.getUTCDate() + NEONATAL_DEATH_DAYS);
  return born.toISOString().slice(0, 10);
}

export function isWithinNeonatalDeathWindow(birthDate: string, deathDate: string) {
  const born = Date.parse(`${birthDate.slice(0, 10)}T00:00:00Z`);
  const died = Date.parse(`${deathDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(born) || !Number.isFinite(died)) return false;
  const ageInDays = Math.floor((died - born) / 86400000);
  return ageInDays >= 0 && ageInDays <= NEONATAL_DEATH_DAYS;
}

export function neonatalDeathLimitMessage(cutoff: string) {
  return cutoff ? `Neonatal limit passed (${cutoff}). Use Deceased.` : "Neonatal limit passed. Use Deceased.";
}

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

export function lifecycleDetailsLabel(action: string) {
  if (["sold", "culled", "transferred_out"].includes(action)) return "Remarks";
  return lifecycleReasonOptions(action).length ? "Additional details" : "Reason";
}
