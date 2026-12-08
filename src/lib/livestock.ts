export const breeds = ["Brahman", "Angus", "Holstein", "Native/Carabao", "Crossbreed"] as const;
export const livestockStatuses = ["active", "sold", "culled", "deceased", "slaughtered", "transferred_out"] as const;
export const healthStatuses = ["excellent", "good", "fair", "poor"] as const;
export const healthStatusHelp = "Excellent: normal appetite, alertness, movement, vital signs, and suitable BCS; no active illness or injury. Good: generally normal; minor non-limiting issue allowed. Fair: mild illness, injury, lameness, reduced appetite, abnormal weight/BCS trend, or active treatment; stable but needs monitoring. Poor: serious illness or injury, severe lameness or weakness, inability to eat or drink normally, rapid weight loss, severe BCS, breathing difficulty, or urgent veterinary care needed. Use clinical assessment; BCS alone does not determine health status.";
export const birthTypes = ["Single", "Twins", "Triplets", "Quadruplets"] as const;
export const calfVigorScores = ["1 - Weak", "2 - Below average", "3 - Normal", "4 - Vigorous"] as const;
export const calvingDifficultyScores = ["1 - No assistance", "2 - Easy pull", "3 - Hard pull", "4 - Surgery"] as const;
export const acquisitionTypes = ["born_on_farm", "purchased", "donated", "transferred_in"] as const;
export const quarantineStatuses = ["not_required", "active", "released"] as const;
export const maxAcquisitionDocuments = 5;
export const maxCattlePhotos = 5;
export type AcquisitionDocument = { url: string; name: string };
export const maxIntakeVaccinations = 10;
export const vaccinationRoutes = ["IM", "SC", "IV", "Oral", "Topical", "Nasal"] as const;
export type IntakeVaccination = {
  medication_name: string;
  record_date: string;
  dose: string;
  administration_route: string;
  veterinarian: string;
  next_due_date: string | null;
  notes: string | null;
};

export function normalizeIntakeVaccinations(value: unknown): IntakeVaccination[] {
  if (!Array.isArray(value)) return [];
  const text = (item: unknown) => typeof item === "string" ? item.trim() : "";
  return value.map((entry) => {
    const item = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
    return {
      medication_name: text(item.medication_name),
      record_date: text(item.record_date),
      dose: text(item.dose),
      administration_route: text(item.administration_route),
      veterinarian: text(item.veterinarian),
      next_due_date: text(item.next_due_date) || null,
      notes: text(item.notes) || null,
    };
  });
}

export function validateIntakeVaccinations(entries: IntakeVaccination[], today = new Date().toISOString().slice(0, 10)) {
  if (entries.length > maxIntakeVaccinations) return `Up to ${maxIntakeVaccinations} vaccination records are allowed`;
  const seen = new Set<string>();
  for (const [index, entry] of entries.entries()) {
    const label = `Vaccination ${index + 1}`;
    if (!entry.medication_name || entry.medication_name.length > 200) return `${label}: product is required and must be at most 200 characters`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.record_date) || Number.isNaN(Date.parse(`${entry.record_date}T00:00:00Z`))) return `${label}: a valid date given is required`;
    if (entry.record_date > today) return `${label}: date given cannot be in the future`;
    const amount = Number.parseFloat(entry.dose);
    if (!entry.dose || !Number.isFinite(amount) || amount <= 0 || amount > 1000) return `${label}: dose must be greater than 0 and no more than 1000`;
    if (entry.dose.length > 100) return `${label}: dose must be at most 100 characters`;
    if (!vaccinationRoutes.includes(entry.administration_route as typeof vaccinationRoutes[number])) return `${label}: choose a valid route of administration`;
    if (!entry.veterinarian || entry.veterinarian.length > 100) return `${label}: administered by is required and must be at most 100 characters`;
    if (entry.next_due_date && (!/^\d{4}-\d{2}-\d{2}$/.test(entry.next_due_date) || Number.isNaN(Date.parse(`${entry.next_due_date}T00:00:00Z`)))) return `${label}: next due date is invalid`;
    if (entry.next_due_date && entry.next_due_date <= entry.record_date) return `${label}: next due date must be after the date given`;
    if (entry.notes && entry.notes.length > 50) return `${label}: notes must be at most 50 characters`;
    const key = [entry.medication_name.toLowerCase(), entry.record_date, entry.dose.toLowerCase(), entry.administration_route, entry.veterinarian.toLowerCase()].join("|");
    if (seen.has(key)) return `${label}: duplicates another vaccination entry`;
    seen.add(key);
  }
  return null;
}

export const livestockFields = [
  "name", "sex", "breed", "birth_date", "birth_weight_kg", "current_weight_kg",
  "color_markings", "status", "acquisition_date", "acquisition_type", "notes", "purchased", "seller",
  "seller_contact", "seller_address", "previous_farm", "purchase_price", "acquisition_remarks", "acquisition_documents", "birth_type", "calf_vigor",
  "calving_difficulty", "weaning_date", "management_decision", "quarantine_status",
  "has_calved", "sire_id", "dam_id",
  "vaccination_treatment_history", "body_condition_score", "health_status", "physical_assessment_notes",
  "photo_urls",
] as const;

export function cattleCategory(sex: unknown, birthDate: unknown, hasCalved = false) {
  const born = new Date(`${String(birthDate).slice(0, 10)}T00:00:00Z`);
  const today = new Date();
  let age = today.getUTCFullYear() - born.getUTCFullYear();
  if (today.getUTCMonth() < born.getUTCMonth() || (today.getUTCMonth() === born.getUTCMonth() && today.getUTCDate() < born.getUTCDate())) age--;
  if (age < 1) return "Calf";
  if (sex === "female") return hasCalved || age >= 2 ? "Cow" : "Heifer";
  return age < 2 ? "Yearling bull" : "Bull";
}

export function withCategory<T extends Record<string, unknown>>(animal: T) {
  return { ...animal, category: cattleCategory(animal.sex, animal.birth_date, animal.has_calved === true) };
}

export function normalizeLivestock(body: Record<string, unknown>) {
  const normalized = { ...body };
  for (const field of livestockFields) if (normalized[field] === "") normalized[field] = null;
  if (typeof normalized.health_status === "string") {
    const healthStatus = normalized.health_status.trim().toLowerCase();
    normalized.health_status = healthStatus === "healthy" ? "good" : healthStatus;
  }
  if ("purchased" in normalized) normalized.purchased = normalized.purchased === true;
  if ("has_calved" in normalized) normalized.has_calved = normalized.has_calved === true;
  if ("photo_urls" in normalized) normalized.photo_urls = Array.isArray(normalized.photo_urls) ? normalized.photo_urls : [];
  if ("acquisition_documents" in normalized) normalized.acquisition_documents = Array.isArray(normalized.acquisition_documents) ? normalized.acquisition_documents : [];
  for (const field of ["birth_weight_kg", "current_weight_kg", "purchase_price", "body_condition_score"] as const) {
    if (normalized[field] !== null && normalized[field] !== undefined) normalized[field] = Number(normalized[field]);
  }
  return normalized;
}

export function validateLivestock(body: Record<string, unknown>) {
  const photoUrls = body.photo_urls ?? [];
  if (!Array.isArray(photoUrls) || photoUrls.length > maxCattlePhotos || photoUrls.some((url) => typeof url !== "string" || !url.startsWith("/uploads/cattle/"))) return `Up to ${maxCattlePhotos} valid cattle photos are allowed`;
  if (body.name != null && (typeof body.name !== "string" || body.name.length > 100)) return "Name cannot exceed 100 characters";
  if (!String(body.breed ?? "").trim()) return "Breed is required";
  if (!(["male", "female"] as string[]).includes(String(body.sex))) return "Sex must be male or female";
  const birthDate = String(body.birth_date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(Date.parse(`${birthDate}T00:00:00Z`))) return "Valid birth date is required";
  if (birthDate > new Date().toISOString().slice(0, 10)) return "Birth date cannot be in the future";
  if (cattleCategory(body.sex, birthDate) === "Calf" && body.has_calved === true) return "A calf cannot have calved before";
  const currentWeight = Number(body.current_weight_kg);
  if (!Number.isFinite(currentWeight) || currentWeight <= 0 || currentWeight > 1000) return "Current weight must be from 0.01 to 1,000 kg";
  if (body.birth_weight_kg != null && (!Number.isFinite(Number(body.birth_weight_kg)) || Number(body.birth_weight_kg) <= 0 || Number(body.birth_weight_kg) > 1000)) return "Birth weight must be from 0.01 to 1,000 kg";
  if (body.purchase_price != null && (!Number.isFinite(Number(body.purchase_price)) || Number(body.purchase_price) <= 0 || Number(body.purchase_price) > 100000000)) return "Purchase price must be from ₱0.01 to ₱100,000,000";
  const acquisitionType = String(body.acquisition_type ?? "born_on_farm");
  const acquisitionDocuments = body.acquisition_documents ?? [];
  if (body.acquisition_remarks != null && (typeof body.acquisition_remarks !== "string" || body.acquisition_remarks.length > 500)) return "Acquisition remarks must be at most 500 characters";
  if (acquisitionType === "born_on_farm" && String(body.acquisition_remarks ?? "").trim()) return "Acquisition remarks are only for purchased, donated, or transferred cattle";
  if (!Array.isArray(acquisitionDocuments) || acquisitionDocuments.length > maxAcquisitionDocuments) return `Up to ${maxAcquisitionDocuments} acquisition documents are allowed`;
  for (const document of acquisitionDocuments) {
    if (!document || typeof document !== "object") return "Each acquisition document needs a file";
    const { url, name } = document as Record<string, unknown>;
    if (typeof url !== "string" || !/^\/uploads\/cattle\/[0-9a-f-]+\.(?:pdf|jpg|png|webp)$/i.test(url)) return "Each acquisition document must be a valid uploaded PDF or image";
    if (name != null && (typeof name !== "string" || name.length > 255)) return "Acquisition document name cannot exceed 255 characters";
  }
  if (acquisitionDocuments.length && acquisitionType === "born_on_farm") return "Acquisition documents are only for purchased, donated, or transferred cattle";
  if (!acquisitionTypes.includes(acquisitionType as typeof acquisitionTypes[number])) return "Invalid acquisition type";
  if (acquisitionType !== "born_on_farm" && !String(body.acquisition_date ?? "").trim()) return "Acquisition date is required";
  if (body.acquisition_date != null && String(body.acquisition_date) > new Date().toISOString().slice(0, 10)) return "Acquisition date cannot be in the future";
  if (acquisitionType === "purchased" && !String(body.seller ?? "").trim()) return "Seller or organization is required for purchased cattle";
  if (acquisitionType === "donated" && !String(body.seller ?? "").trim()) return "Donor or organization is required for donated cattle";
  if (acquisitionType === "transferred_in" && !String(body.previous_farm ?? "").trim()) return "Previous farm is required for transferred cattle";
  if (String(body.seller_contact ?? "").trim() && !/^\+639\d{9}$/.test(String(body.seller_contact))) return "Contact must use +639XXXXXXXXX format";
  if (acquisitionType !== "born_on_farm" && !String(body.seller_address ?? "").trim()) return "Acquisition address is required";
  if (acquisitionType === "purchased" && body.purchase_price == null) return "Purchase price is required for purchased cattle";
  for (const field of ["acquisition_date", "weaning_date"] as const) if (body[field] != null && (!/^\d{4}-\d{2}-\d{2}$/.test(String(body[field])) || Number.isNaN(Date.parse(`${body[field]}T00:00:00Z`)))) return `Invalid ${field}`;
  if (body.weaning_date != null && String(body.weaning_date) < birthDate) return "Weaning date cannot be earlier than birth date";
  if (!livestockStatuses.includes(String(body.status ?? "active") as typeof livestockStatuses[number])) return "Invalid status";
  if (!quarantineStatuses.includes(String(body.quarantine_status ?? "not_required") as typeof quarantineStatuses[number])) return "Invalid quarantine status";
  if (body.body_condition_score != null && (!Number.isInteger(Number(body.body_condition_score)) || Number(body.body_condition_score) < 1 || Number(body.body_condition_score) > 6)) return "BCS must be an integer from 1 to 6";
  if (body.health_status != null && !healthStatuses.includes(String(body.health_status) as typeof healthStatuses[number])) return "Invalid health status";
  for (const field of ["notes", "vaccination_treatment_history", "physical_assessment_notes"] as const) if (body[field] != null && String(body[field]).length > 150) return `${field.replaceAll("_", " ")} cannot exceed 150 characters`;
  if (!birthTypes.includes(String(body.birth_type) as typeof birthTypes[number])) return "Birth type is required";
  if (body.calf_vigor != null && !calfVigorScores.includes(String(body.calf_vigor) as typeof calfVigorScores[number])) return "Invalid calf vigor";
  if (body.calving_difficulty != null && !calvingDifficultyScores.includes(String(body.calving_difficulty) as typeof calvingDifficultyScores[number])) return "Invalid calving difficulty";
  return null;
}
