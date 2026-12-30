import { useEffect, useState } from "react";
import { createApplication } from "../../db/applications";
import { getLiveOpenings, type LiveOpening } from "../../release/live";
import { openExternal } from "../../lib/open";
import { reportError } from "../../lib/report";
import CompanyLogo from "../../components/CompanyLogo";
import { agoLabel } from "./format";

/**
 * Real just-posted openings from watchlist companies' ATS boards — surfaced on Home
 * because they're the most time-sensitive thing in the app. Cached-first paint, then
 * a background refresh. Renders nothing when there's nothing live.
 */
export function LiveNowWidget({ onSeeAll }: { onSeeAll: () => void }) {
  const [items, setItems] = useState<LiveOpening[]>([]);
  useEffect(() => {
    getLiveOpenings().then(setItems).catch((e) => reportError("dashboard: live openings", e));
  }, []);
  if (items.length === 0) return null;

  async function apply(o: LiveOpening) {
    try {
      await createApplication({
        company_name: o.company, role_title: o.title, job_link: o.url,
        location: o.location, status: "applied", date_applied: new Date().toISOString().slice(0, 10),
        source: "live-ats", company_priority: o.priority,
        posting_posted_at: o.postedAt ? new Date(o.postedAt * 1000).toISOString() : null,
      });
    } catch (e) { console.error(e); }
    openExternal(o.url).catch(console.error);
  }

  const newCount = items.filter((o) => o.isNew).length;
  return (
    <div className="card live-now-card">
      <div className="card-head">
        <div><h2>Live now <span className="live-dot" aria-hidden /></h2>
          <p className="sub">Real postings, tailored to your target season &amp; level{newCount > 0 ? ` · ${newCount} new` : ""}</p></div>
        <button type="button" className="btn small" onClick={onSeeAll}>See all on Radar</button>
      </div>
      <div className="live-now-list">
        {items.slice(0, 4).map((o) => (
          <div className={`live-now-item ${o.priority}`} key={o.url}>
            <CompanyLogo company={o.company} />
            <div className="live-now-tx">
              <div className="live-now-co"><b>{o.company}</b>{o.isNew && <span className="live-new">NEW</span>}{o.postedAt && <span className="live-now-age">{agoLabel(o.postedAt)}</span>}</div>
              <span className="live-now-title">{o.title}</span>
            </div>
            <button type="button" className="btn small primary" onClick={() => apply(o)}>Apply ↗</button>
          </div>
        ))}
      </div>
    </div>
  );
}
