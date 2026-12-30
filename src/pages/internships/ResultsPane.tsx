import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ErrorState, LoadingState } from "../../components/PageState";
import type { ApplicationRow } from "../../db/types";
import type { RankedListing } from "../../listings/types";
import { JobListItem } from "./JobListItem";

interface ResultsPaneProps {
  shown: RankedListing[];
  total: number;
  listingsCount: number;
  sort: "relevance" | "recent";
  onSortChange: (s: "relevance" | "recent") => void;
  listView: "browse" | "saved" | "queue";
  onListViewChange: (v: "browse" | "saved" | "queue") => void;
  savedCount: number;
  queueCount: number;
  loading: boolean;
  error: string;
  emptyTitle: string;
  emptyDetail: string;
  anyActive: boolean;
  onClearAll: () => void;
  onRetry: () => void;
  appByUrl: Map<string, ApplicationRow>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function ResultsPane({
  shown, total, listingsCount, sort, onSortChange, listView, onListViewChange, savedCount, queueCount,
  loading, error, emptyTitle, emptyDetail, anyActive, onClearAll, onRetry, appByUrl, selectedId, onSelect,
}: ResultsPaneProps) {
  // Only the job cards scrolled into view (plus a small overscan) are ever
  // mounted, so scrolling stays smooth regardless of how many roles are in
  // the feed — instead of all up to MAX_SHOWN rendering their full DOM at once.
  const listScrollRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: shown.length,
    getScrollElement: () => listScrollRef.current,
    estimateSize: () => 178,
    overscan: 8,
  });

  return (
    <aside className="results">
      <div className="results-head">
        <div className="count">Showing <b>{shown.length}</b> of <b>{total}</b> tailored roles</div>
        <div className="seg">
          <button type="button" className={sort === "relevance" ? "on" : ""} onClick={() => onSortChange("relevance")}>Best fit</button>
          <button type="button" className={sort === "recent" ? "on" : ""} onClick={() => onSortChange("recent")}>Newest</button>
        </div>
      </div>
      <div className="list-views">
        <button type="button" className={listView === "browse" ? "on" : ""} onClick={() => onListViewChange("browse")}>Browse</button>
        <button type="button" className={listView === "saved" ? "on" : ""} onClick={() => onListViewChange("saved")}>Saved{savedCount ? <span className="vn">{savedCount}</span> : null}</button>
        <button type="button" className={listView === "queue" ? "on" : ""} onClick={() => onListViewChange("queue")}>Queue{queueCount ? <span className="vn">{queueCount}</span> : null}</button>
      </div>
      <div className="list" ref={listScrollRef}>
        {loading && listingsCount === 0 ? (
          <LoadingState title="Loading jobs" detail="Fetching and tailoring the internship feed." />
        ) : error && listingsCount === 0 ? (
          <ErrorState
            title="Couldn't load jobs"
            detail={error}
            action={<button type="button" onClick={() => onRetry()}>Retry</button>}
          />
        ) : shown.length === 0 ? (
          <div className="empty">
            <b>{emptyTitle}</b>
            <p>{emptyDetail}</p>
            {listView === "browse" && listingsCount > 0 && anyActive && (
              <div className="mt-sm"><button type="button" className="secondary small" onClick={onClearAll}>Clear filters</button></div>
            )}
          </div>
        ) : (
          <div style={{ position: "relative", width: "100%", height: rowVirtualizer.getTotalSize() }}>
            {rowVirtualizer.getVirtualItems().map((vi) => {
              const l = shown[vi.index];
              return (
                <div
                  key={l.id}
                  data-index={vi.index}
                  ref={rowVirtualizer.measureElement}
                  style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${vi.start}px)`, paddingBottom: 10 }}
                >
                  <JobListItem l={l} isSelected={selectedId === l.id} isSaved={appByUrl.has(l.url)} onSelect={onSelect} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
