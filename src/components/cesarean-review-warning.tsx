import { AlertTriangle } from "lucide-react";
import { isCesareanReviewDue } from "@/lib/breeding-rules";

export default function CesareanReviewWarning({ daysPregnant, compact = false }: { daysPregnant: number; compact?: boolean }) {
  if (!isCesareanReviewDue(daysPregnant)) return null;
  return (
    <div className={`cesarean-review-warning${compact ? " is-compact" : ""}`} role="alert">
      <AlertTriangle size={compact ? 15 : 18} aria-hidden="true" />
      <span>
        <strong>Cesarean Evaluation</strong>
        <small>Past 294 days. Veterinary review is recommended for possible cesarean.</small>
      </span>
    </div>
  );
}
