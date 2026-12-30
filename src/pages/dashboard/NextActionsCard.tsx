import type { ReactNode } from "react";
import type { NextAction } from "../../actions/engine";
import { ErrorState } from "../../components/PageState";
import { nbaGroup } from "./format";

const NBA_ICON: Record<"apply" | "followup" | "prep" | "network", ReactNode> = {
  apply: <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4.5 13.5H11l-1 8.5 8.5-11.5H12z" /></svg>,
  followup: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 7v5l3 2" /><circle cx="12" cy="12" r="8.5" /></svg>,
  prep: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.5A2.5 2.5 0 016.5 3H19v15H6.5A2.5 2.5 0 004 20.5z" /></svg>,
  network: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round"><circle cx="9" cy="8" r="3" /><path d="M3.5 19a5.5 5.5 0 0111 0" /><circle cx="18" cy="9" r="2.2" /></svg>,
};

export function NextActionsCard({ actions, loading, error, onRetry, onGo }: {
  actions: NextAction[];
  loading: boolean;
  error: string;
  onRetry: () => void;
  onGo: (href: string) => void;
}) {
  return (
      <div className="card">
        <div className="card-head">
          <div><h2>Next best actions</h2><p className="sub">Ordered by what closes soonest, not by what's newest.</p></div>
        </div>
        {loading ? (
          <p className="hint">Prioritizing your day…</p>
        ) : error ? (
          <ErrorState
            title="Couldn't load next actions"
            detail={error}
            action={<button type="button" className="btn small" onClick={onRetry}>Retry</button>}
          />
        ) : actions.length === 0 ? (
          <div className="empty">
            <b>You're all caught up</b>
            <p>Nothing is waiting on you today. Connect the feed to keep suggestions coming.</p>
            <button type="button" className="btn small primary" onClick={() => onGo("/internships")}>Connect the feed</button>
          </div>
        ) : (
          <ul className="nba-list">
            {actions.map((a) => (
              <li className="nba" key={a.key}>
                <span className={`nba-dot ${nbaGroup(a.kind)}`}>{NBA_ICON[nbaGroup(a.kind)]}</span>
                <span className="nba-body"><b>{a.title}</b><span>{a.detail}</span></span>
                <button type="button" className="btn small" onClick={() => onGo(a.href)}>Go</button>
              </li>
            ))}
          </ul>
        )}
      </div>
  );
}
