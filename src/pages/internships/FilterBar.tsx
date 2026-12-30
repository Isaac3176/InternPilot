import FilterPill from "../../components/FilterPill";
import { LOCATION_SUGGESTIONS } from "../../data/locations";
import { SearchBox } from "./SearchBox";
import { JOB_TYPES, type JobType } from "./format";

const BROWSE_LOCATION_OPTIONS = LOCATION_SUGGESTIONS.slice(0, 15);

interface FilterBarProps {
  searchResetKey: number;
  onSearchChange: (v: string) => void;
  selectedTypes: JobType[];
  onToggleType: (t: JobType) => void;
  location: string;
  onLocationChange: (v: string) => void;
  onlyNew: boolean;
  onOnlyNewChange: (v: boolean) => void;
  matchesMyRoles: boolean;
  onMatchesMyRolesChange: (v: boolean) => void;
  hideIneligible: boolean;
  onHideIneligibleChange: (v: boolean) => void;
  hasRoles: boolean;
  moreCount: number;
  anyActive: boolean;
  loading: boolean;
  onClearAll: () => void;
  onRefresh: () => void;
}

export function FilterBar({
  searchResetKey, onSearchChange, selectedTypes, onToggleType, location, onLocationChange,
  onlyNew, onOnlyNewChange, matchesMyRoles, onMatchesMyRolesChange, hideIneligible, onHideIneligibleChange,
  hasRoles, moreCount, anyActive, loading, onClearAll, onRefresh,
}: FilterBarProps) {
  return (
    <div className="filter-bar">
      <SearchBox key={searchResetKey} onChange={onSearchChange} />
      <FilterPill label="Job Type" count={selectedTypes.length}>
        <div className="popover-title">Job Type</div>
        <div className="popover-sub">Filter by job type</div>
        {selectedTypes.length > 0 && (
          <div className="popover-chips">
            {selectedTypes.map((t) => (
              <span className="tag-chip" key={t}>{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => onToggleType(t)}>×</button></span>
            ))}
          </div>
        )}
        {JOB_TYPES.map((t) => (
          <label className="opt-check" key={t}>
            <input type="checkbox" checked={selectedTypes.includes(t)} onChange={() => onToggleType(t)} />{t}
          </label>
        ))}
      </FilterPill>
      <FilterPill label="Location" count={location.trim() ? 1 : 0} width={360}>
        <div className="popover-title">Location</div>
        <div className="popover-sub">Choose a common location or enter your own.</div>
        <div className="popover-chips location-options">
          {BROWSE_LOCATION_OPTIONS.map((opt) => (
            <button
              type="button"
              key={opt}
              className={location.trim().toLowerCase() === opt.toLowerCase() ? "on" : ""}
              onClick={() => onLocationChange(opt)}
            >
              {opt}
            </button>
          ))}
        </div>
        <div className="popover-divider" />
        <input placeholder="Custom city, state, or country" value={location} onChange={(e) => onLocationChange(e.target.value)} />
        {location.trim() && <button type="button" className="pop-clear mt-sm" onClick={() => onLocationChange("")}>Clear location</button>}
      </FilterPill>
      <FilterPill label="More filters" count={moreCount} width={260}>
        <div className="popover-title">More filters</div>
        <div className="popover-sub">Refine your results</div>
        <label className="opt-check"><input type="checkbox" checked={onlyNew} onChange={(e) => onOnlyNewChange(e.target.checked)} />New postings only</label>
        {hasRoles && <label className="opt-check"><input type="checkbox" checked={matchesMyRoles} onChange={(e) => onMatchesMyRolesChange(e.target.checked)} />Matches my roles</label>}
        <label className="opt-check"><input type="checkbox" checked={hideIneligible} onChange={(e) => onHideIneligibleChange(e.target.checked)} />Hide likely ineligible</label>
      </FilterPill>
      {anyActive && <button type="button" className="pop-clear" onClick={onClearAll}>Clear all</button>}
      <button type="button" className="secondary" onClick={onRefresh} disabled={loading} style={{ marginLeft: "auto" }}>{loading ? "Loading…" : "Refresh"}</button>
    </div>
  );
}
