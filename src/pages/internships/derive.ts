import { jdSkillMatch, type JdMatch } from "../../listings/match";
import { matchesLocationFilter } from "../../listings/location";
import { assessEligibility } from "../../listings/eligibility";
import { matchCompany } from "../../ranking/companies";
import type { RankedListing } from "../../listings/types";
import type { ApplicationRow, Profile } from "../../db/types";
import type { TargetOpening } from "./TargetOpenings";
import { MAX_SHOWN, jobTypeOf, type JobType } from "./format";

export interface ListingFilters {
  search: string;
  selectedTypes: JobType[];
  location: string;
  onlyNew: boolean;
  matchesMyRoles: boolean;
  hideIneligible: boolean;
  sort: "relevance" | "recent";
}

export function filterListings(listings: RankedListing[], f: ListingFilters, profile: Profile | null): RankedListing[] {
  const { selectedTypes, onlyNew, matchesMyRoles, hideIneligible, sort } = f;
  const term = f.search.trim().toLowerCase();
  const loc = f.location.trim();
  let rows = listings.filter((l) => {
    if (onlyNew && !l.isNew) return false;
    if (selectedTypes.length && !selectedTypes.includes(jobTypeOf(l.title))) return false;
    if (loc && !matchesLocationFilter(loc, l.locations, l.remote)) return false;
    if (term && !l.company.toLowerCase().includes(term) && !l.title.toLowerCase().includes(term)) return false;
    if (matchesMyRoles && !l.matchesRoles) return false;
    if (hideIneligible && assessEligibility(profile, l).level === "ineligible") return false;
    return true;
  });
  if (sort === "recent") rows = [...rows].sort((a, b) => (b.datePosted ?? 0) - (a.datePosted ?? 0));
  return rows.slice(0, MAX_SHOWN);
}

// Tier-A openings: brand-new postings from your instant/high watchlist companies, not yet applied.
export function findTargetOpenings(listings: RankedListing[], appByUrl: Map<string, ApplicationRow>): TargetOpening[] {
  const out: TargetOpening[] = [];
  const seen = new Set<string>();
  for (const l of listings) {
    if (!l.isNew || appByUrl.has(l.url) || seen.has(l.id)) continue;
    const tc = matchCompany(l.company);
    if (!tc || (tc.priority !== "instant" && tc.priority !== "high")) continue;
    seen.add(l.id);
    out.push({ l, tc });
    if (out.length >= 6) break;
  }
  return out;
}

// Skill match: prefer the fetched JD; else use source-extracted skills; else title-based score.
export function computeSkillMatch(selDesc: string | undefined, resumeHay: string, selected: RankedListing | null): JdMatch | null {
  if (selDesc && resumeHay.trim()) return jdSkillMatch(selDesc, resumeHay);
  if (selected?.skills?.length && resumeHay.trim()) {
    const matched = selected.skills.filter((s) => resumeHay.includes(s.toLowerCase()));
    const missing = selected.skills.filter((s) => !resumeHay.includes(s.toLowerCase()));
    return { matched, missing, score: Math.round((matched.length / selected.skills.length) * 100) };
  }
  return null;
}

export function emptyStateCopy(
  listView: "browse" | "saved" | "queue",
  listingsCount: number,
  activeFilterLabels: string[],
): { title: string; detail: string } {
  const title = listView === "saved" ? "No saved roles yet"
    : listView === "queue" ? "Your apply queue is clear"
    : listingsCount === 0 ? "No listings loaded"
      : activeFilterLabels.length ? "No listings match these filters" : "No tailored listings right now";
  const detail = listView === "saved"
    ? "Click Save on a posting to keep it here."
    : listView === "queue"
      ? "Strong unsaved matches appear here after the feed is filtered by your profile, location, season, and eligibility."
      : listingsCount === 0
        ? "Refresh the feed to check the configured listing sources."
        : activeFilterLabels.length
          ? `Active filters: ${activeFilterLabels.join(", ")}. Try clearing one filter or editing your profile targets.`
          : "Your current profile filters did not leave any visible listings. Refresh or broaden your profile targets.";
  return { title, detail };
}
