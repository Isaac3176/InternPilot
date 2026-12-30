import type { ActionKind } from "../../actions/engine";
import type { StatusCounts } from "../../db/metrics";
import type { Status } from "../../db/types";

export const WEEKLY_GOAL = 5;

export const STAGE_META = [
  { k: "interested", lb: "Interested", v: "--s-interested" },
  { k: "applied", lb: "Applied", v: "--s-applied" },
  { k: "oa", lb: "Assessment", v: "--s-oa" },
  { k: "interview", lb: "Interview", v: "--s-interview" },
  { k: "offer", lb: "Offer", v: "--s-offer" },
] as const;

export const PILL_LABEL: Record<Status, string> = {
  interested: "Interested", applied: "Applied", oa: "Assessment",
  interview: "Interview", offer: "Offer", rejected: "Rejected",
};

/** Map the engine's fine-grained action kinds to the four visual groups. */
export function nbaGroup(kind: ActionKind): "apply" | "followup" | "prep" | "network" {
  switch (kind) {
    case "apply": return "apply";
    case "followup": case "outcome": return "followup";
    case "oa": case "interview": case "profile": return "prep";
    case "referral": case "thankyou": return "network";
  }
}

export function pipelineNote(c: StatusCounts): string {
  if (c.applied === 0) return "Nothing applied yet — the funnel starts filling once you send your first application.";
  if (c.offer > 0) return "One offer in hand. Keep the funnel warm until you sign.";
  if (c.interview > 0) return "Interviews are the bottleneck to watch this month.";
  return "No interviews yet. Volume at the top usually fixes this before résumé edits do.";
}

export function agoLabel(sec: number | null): string {
  if (!sec) return "";
  const hrs = Math.floor((Date.now() / 1000 - sec) / 3600);
  if (hrs < 1) return "just posted";
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? "yesterday" : `${days}d ago`;
}
