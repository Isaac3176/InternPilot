import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { listApplications } from "../db/applications";
import { listEmails } from "../db/emails";
import { outreachImpact, type OutreachImpact } from "../diagnostics/outreachImpact";
import { reportError } from "../lib/report";
import { downloadText } from "../lib/download";
import { hasApiKey } from "../ai/settings";
import { writeProgressSummary } from "../ai/progressSummary";
import { applicationsToCsv, csvFileName } from "../apply/csvExport";
import {
  buildProgressReport, templateSummary, reportToMarkdown, reportFileName, FOLLOW_UP_DAYS,
  type ProgressReport, type ReportSummary,
} from "../diagnostics/progressReport";
import type { ApplicationRow, EmailRow } from "../db/types";

const STATUS_TEXT: Record<string, string> = { applied: "Waiting", oa: "Assessment", interview: "Interview", offer: "Offer", rejected: "Rejected" };

export default function ProgressReportPage() {
  const [apps, setApps] = useState<ApplicationRow[] | null>(null);
  const [emails, setEmails] = useState<EmailRow[]>([]);
  useEffect(() => {
    listApplications().then(setApps).catch((e) => { reportError("progress report: load applications", e); setApps([]); });
    // Optional: only linked recruiter emails feed the outreach comparison.
    listEmails().then(setEmails).catch(() => setEmails([]));
  }, []);

  const report = useMemo(() => (apps ? buildProgressReport(apps) : null), [apps]);
  const outreach = useMemo(() => (apps ? outreachImpact(apps, emails) : null), [apps, emails]);
  const [aiSummary, setAiSummary] = useState<ReportSummary | null>(null);
  const [note, setNote] = useState("");
  const [writing, setWriting] = useState(false);
  const summary = useMemo(() => aiSummary ?? (report ? templateSummary(report) : null), [aiSummary, report]);

  async function writeWithAI() {
    if (!report) return;
    setWriting(true);
    try {
      const r = await writeProgressSummary(report);
      setAiSummary(r.summary);
      setNote(r.note ?? "");
    } catch (e) {
      reportError("progress report: AI summary", e);
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setWriting(false);
    }
  }

  if (!report || !summary) {
    return <div className="diag"><div className="page-header"><div><h1>Progress report</h1></div></div><p className="hint">Reading your applications…</p></div>;
  }

  return (
    <div className="diag report">
      <div className="page-header">
        <div>
          <h1>Progress report</h1>
          <p>How your search is going, from everything in your tracker.</p>
        </div>
        <div className="report-actions">
          <button type="button" onClick={() => downloadText(reportFileName(report), reportToMarkdown(report, summary, outreach), "text/markdown;charset=utf-8")} disabled={report.totals.tracked === 0}>
            Download report
          </button>
          <button type="button" className="secondary" onClick={() => downloadText(csvFileName(), "﻿" + applicationsToCsv(apps ?? []), "text/csv;charset=utf-8")} disabled={report.totals.tracked === 0}>
            Download spreadsheet
          </button>
        </div>
      </div>

      <SummaryCard
        summary={summary}
        note={note}
        action={report.totals.applications > 0 && (hasApiKey() ? (
          <button type="button" className="secondary" onClick={writeWithAI} disabled={writing}>
            {writing ? "Writing…" : summary.source === "openai" ? "Rewrite" : "Write with AI"}
          </button>
        ) : (
          <Link className="btn-link" to="/settings">Add an AI key for a written summary</Link>
        ))}
      />
      <StatTiles r={report} />
      <WaitingCard r={report} />
      <OACard r={report} />
      <FollowUpCard r={report} />
      <OutreachCard o={outreach} />
      <IssuesCard r={report} />

      <section className="diag-card">
        <details>
          <summary><h2>All applications ({report.totals.applications})</h2></summary>
          <AppTable rows={report.rows.map((x) => ({ app: x.app, cols: [STATUS_TEXT[x.app.status] ?? x.app.status, x.appliedOn ?? "Unknown", x.daysWaiting ?? "—"] }))} head={["Status", "Applied", "Days waiting"]} />
        </details>
      </section>

      <p className="diag-caveat">
        "No response recorded" means nothing has been logged in InternPilot — check your inbox and the employer portal before assuming an outcome. Repeated entries are counted as-is; see Tracking issues.
      </p>
    </div>
  );
}

export function SummaryCard({ summary, action, note }: { summary: ReportSummary; action?: ReactNode; note?: string }) {
  return (
    <section className="diag-card report-summary">
      <div className="report-summary-head">
        <h2>Summary {summary.source === "openai" && <span className="report-badge">AI-written</span>}</h2>
        {action}
      </div>
      {note && <p className="diag-sub">{note}</p>}
      <p className="report-overview">{summary.overview}</p>
      <span className="eyebrow">Next steps</span>
      <ol className="report-steps">{summary.nextSteps.map((s, i) => <li key={i}>{s}</li>)}</ol>
    </section>
  );
}

function StatTiles({ r }: { r: ProgressReport }) {
  const t = r.totals;
  const tiles = [
    { label: "Applications", value: t.applications, sub: `${t.companies} companies` },
    { label: "No response yet", value: t.waiting, sub: `${r.pct.waiting}% of applications` },
    { label: "Rejected", value: t.rejected, sub: `${r.pct.rejected}% of applications` },
    { label: "Assessments", value: r.oa.length, sub: `${t.oaOpen} still open` },
    { label: "Interviews", value: t.interviewing, sub: `${t.offers} offer${t.offers === 1 ? "" : "s"}` },
  ];
  return (
    <div className="report-tiles">
      {tiles.map((x) => (
        <div className="report-tile" key={x.label}>
          <span className="report-tile-lbl">{x.label}</span>
          <b className="mono">{x.value}</b>
          <span className="report-tile-sub">{x.sub}</span>
        </div>
      ))}
    </div>
  );
}

function WaitingCard({ r }: { r: ProgressReport }) {
  if (r.totals.waiting === 0) return null;
  const max = Math.max(1, ...r.aging.map((b) => b.count));
  return (
    <section className="diag-card">
      <h2>Waiting for a response</h2>
      <p className="diag-sub">
        {r.totals.waiting} applications have nothing recorded since you applied{r.medianWait != null ? ` — median wait ${r.medianWait} days` : ""}. Many employers take 4–8 weeks, so silence isn't a rejection.
      </p>
      <div className="rej-hist">
        {r.aging.map((b) => (
          <div className="rej-row" key={b.label}>
            <span className="rej-lbl">{b.label}</span>
            <div className="rej-track"><span className="rej-fill" style={{ width: `${(b.count / max) * 100}%` }} /></div>
            <span className="rej-n mono">{b.count}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function OACard({ r }: { r: ProgressReport }) {
  if (r.oa.length === 0) return null;
  return (
    <section className="diag-card">
      <h2>Online assessments</h2>
      <p className="diag-sub">Roles that sent you an OA. Log how each one went in <Link to="/oa">OA Lab</Link> to get targeted practice.</p>
      <AppTable head={["Result"]} rows={r.oa.map((o) => ({ app: o.app, cols: [o.result === "open" ? "Still open" : "Didn't move forward"] }))} />
    </section>
  );
}

function FollowUpCard({ r }: { r: ProgressReport }) {
  if (r.followUps.length === 0) return null;
  return (
    <section className="diag-card">
      <h2>Worth a follow-up</h2>
      <p className="diag-sub">Waiting {FOLLOW_UP_DAYS}+ days, oldest first. Check the portal, then message a recruiter or contact if you have one.</p>
      <AppTable head={["Applied", "Days waiting"]} rows={r.followUps.map((f) => ({ app: f.app, cols: [f.appliedOn ?? "", f.daysWaiting ?? ""] }))} />
    </section>
  );
}

function OutreachCard({ o }: { o: OutreachImpact | null }) {
  if (!o) return null;
  const rows: [string, typeof o.emailed][] = [["Emailed a recruiter", o.emailed], ["Didn't", o.notEmailed]];
  return (
    <section className="diag-card" data-testid="outreach-impact">
      <h2>Recruiter emails</h2>
      <p className="diag-sub">{o.verdict}</p>
      <div className="report-table-wrap">
        <table className="seg-table report-table">
          <thead><tr><th></th><th>Applications</th><th>Heard back</th><th>Reached an assessment</th></tr></thead>
          <tbody>
            {rows.map(([label, g]) => (
              <tr key={label}>
                <td className="seg-name">{label}</td>
                <td className="mono">{g.applications}</td>
                <td className="mono">{g.heardBackPct}%</td>
                <td className="mono">{g.advancedPct}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="diag-caveat">
        {o.recruiterReplies} recruiter{o.recruiterReplies === 1 ? "" : "s"} wrote back. Correlation, not cause — you may email about the roles you're strongest for.
        Emails come from Gmail sync; link any it missed on the <Link to="/emails">Emails</Link> page.
      </p>
    </section>
  );
}

function IssuesCard({ r }: { r: ProgressReport }) {
  const { duplicates, missingDate } = r.issues;
  if (duplicates.length === 0 && missingDate === 0) return null;
  return (
    <section className="diag-card">
      <h2>Tracking issues</h2>
      <p className="diag-sub">Fixing these in <Link to="/applications">Applications</Link> makes every number above more accurate.</p>
      <ul className="report-issues">
        {duplicates.map((g) => <li key={g.link}><b>{g.company}</b> — {g.ids.length} entries share one job link; possibly the same application tracked twice.</li>)}
        {missingDate > 0 && <li><b>{missingDate} application{missingDate === 1 ? "" : "s"}</b> {missingDate === 1 ? "has" : "have"} no application date, so waiting time can't be measured.</li>}
      </ul>
    </section>
  );
}

function AppTable({ head, rows }: { head: string[]; rows: { app: ApplicationRow; cols: (string | number)[] }[] }) {
  return (
    <div className="report-table-wrap">
      <table className="seg-table report-table">
        <thead><tr><th>Company</th><th>Role</th>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map(({ app, cols }) => (
            <tr key={app.id}>
              <td className="seg-name">{app.company_name ?? "Unknown"}</td>
              <td className="report-role">{app.role_title}</td>
              {cols.map((c, i) => <td key={i} className="mono">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
