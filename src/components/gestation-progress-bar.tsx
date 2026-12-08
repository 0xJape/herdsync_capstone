export default function GestationProgressBar({ daysPregnant, maxDays = 283, label, compact = false }: { daysPregnant: number; maxDays?: number; label: string; compact?: boolean }) {
  const percent = Math.max(0, Math.min(100, Math.round((daysPregnant / maxDays) * 100)));
  return (
    <div
      className={`gestation-trimester-bar${compact ? " is-compact" : ""}`}
      role="img"
      aria-label={`Gestation progress: ${daysPregnant} days. First Trimester, Second Trimester, Third Trimester. Current stage: ${label}.`}
    >
      <span className="gestation-trimester-segment first" title="First Trimester"/>
      <span className="gestation-trimester-segment second" title="Second Trimester"/>
      <span className="gestation-trimester-segment third" title="Third Trimester"/>
      <span className="gestation-current-marker" style={{ left: `${percent}%` }} title={`Current progress: day ${daysPregnant} of ${maxDays} (${percent}%)`}/>
    </div>
  );
}
