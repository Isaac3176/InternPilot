import { scoreTier } from "../../listings/scoreTier";
import type { RankedListing } from "../../listings/types";
import type { Status } from "../../db/types";

export const MAX_SHOWN = 200;
export const JOB_TYPES = ["Internship", "Co-op", "Full-time"] as const;
export type JobType = (typeof JOB_TYPES)[number];

export function jobTypeFromPref(value: string): JobType | null {
  if (value === "internship") return "Internship";
  if (value === "coop") return "Co-op";
  if (value === "new_grad") return "Full-time";
  return null;
}

export const STAGES = ["Saved", "Applied", "Assessment", "Interview", "Offer"];
export const STATUS_STAGE: Record<Status, number> = {
  interested: 0, applied: 1, oa: 2, interview: 3, offer: 4, rejected: 1,
};

export function jobTypeOf(title: string): JobType {
  const t = title.toLowerCase();
  if (/co-?op/.test(t)) return "Co-op";
  if (/intern/.test(t)) return "Internship";
  if (/new ?grad|university grad|early career|full[- ]?time/.test(t)) return "Full-time";
  return "Internship";
}
export function postedAgo(datePosted?: number): string {
  if (!datePosted) return "";
  const hours = (Date.now() - datePosted * 1000) / 3_600_000;
  if (hours < 1) return "Just posted";
  if (hours < 24) return `Posted ${Math.floor(hours)}h ago`;
  if (hours < 48) return "Posted yesterday";
  return `Posted ${Math.floor(hours / 24)} days ago`;
}
export function initials(name: string): string {
  return name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}
export function bandColor(v: number): string {
  const t = scoreTier(v);
  return t === "good" ? "var(--beacon)" : t === "accent" ? "var(--accent)" : "var(--warn)";
}
// A score is an estimate when the posting never gave us its required skills.
export function isEstimate(l: RankedListing): boolean {
  return !l.skills || l.skills.length === 0;
}
export function shortLocations(locs: string[]): string {
  if (locs.length <= 3) return locs.join(", ") || "—";
  return `${locs.slice(0, 3).join(", ")} +${locs.length - 3} more`;
}
