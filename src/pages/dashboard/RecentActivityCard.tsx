import type { ApplicationRow } from "../../db/types";
import CompanyLogo from "../../components/CompanyLogo";
import { PILL_LABEL } from "./format";

export function RecentActivityCard({ recent, onOpenApplications }: { recent: ApplicationRow[]; onOpenApplications: () => void }) {
  return (
      <div className="card">
        <div className="card-head"><div><h2>Recent activity</h2></div><button type="button" className="btn small" onClick={() => onOpenApplications()}>View all</button></div>
        {recent.length === 0 ? (
          <div className="empty">
            <b>No applications yet</b>
            <p>Add your first application or import one from the feed to start tracking.</p>
            <button type="button" className="btn small primary" onClick={() => onOpenApplications()}>Add application</button>
          </div>
        ) : (
          <table>
            <thead>
              <tr><th>Company</th><th>Status</th><th style={{ textAlign: "right" }}>Updated</th></tr>
            </thead>
            <tbody>
              {recent.map((a) => {
                const name = a.company_name ?? "—";
                const date = (a.date_applied ?? a.date_saved)?.slice(5, 10) ?? "";
                return (
                  <tr key={a.id}>
                    <td>
                      <span className="co"><CompanyLogo company={name} />{name}</span>
                      <span style={{ display: "block", fontSize: 12, color: "var(--slate)", marginLeft: 31, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "26ch" }}>{a.role_title}</span>
                    </td>
                    <td><span className={`status ${a.status}`}><i />{PILL_LABEL[a.status]}</span></td>
                    <td className="num-cell muted" style={{ textAlign: "right", fontSize: 12 }}>{date}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
  );
}
