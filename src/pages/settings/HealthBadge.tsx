export type HealthState = "ok" | "warn" | "fail";
export type HealthCheckItem = { label: string; detail: string; state: HealthState };

export function HealthBadge({ state }: { state: HealthState }) {
  const label = state === "ok" ? "Ready" : state === "warn" ? "Check" : "Fix";
  return <span className={`prod-health-badge ${state}`}>{label}</span>;
}
