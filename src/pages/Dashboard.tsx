import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getNextActions, type NextAction } from "../actions/engine";
import { APP_RECORDED_EVENT } from "../bridge/shared";
import {
  getFunnelRates,
  getReferralStats,
  getResumeVersionPerformance,
  getStatusCounts,
  getWeeklyApplications,
  type FunnelRates,
  type ReferralStats,
  type ResumeVersionPerf,
  type StatusCounts,
  type WeekBucket,
} from "../db/metrics";
import { listApplications } from "../db/applications";
import { getReminders, type Reminder } from "../db/reminders";
import { notifyNewReminders } from "../lib/notify";
import { getStrategyRecommendation, type Strategy } from "../ai/strategy";
import { reportError } from "../lib/report";
import { ErrorState, LoadingState, PageNotice } from "../components/PageState";
import type { ApplicationRow } from "../db/types";
import { LiveNowWidget } from "./dashboard/LiveNowWidget";
import { WeeklyCheckInCard } from "./dashboard/WeeklyCheckInCard";
import { DiagnosticsInsight } from "./dashboard/DiagnosticsInsight";
import { PrepWidget } from "./dashboard/PrepWidget";
import { PipelineCard } from "./dashboard/PipelineCard";
import { NextActionsCard } from "./dashboard/NextActionsCard";
import { StrategyCard } from "./dashboard/StrategyCard";
import { WeeklyChartCard } from "./dashboard/WeeklyChartCard";
import { ConversionRatesCard } from "./dashboard/ConversionRatesCard";
import { ResumePerfCard } from "./dashboard/ResumePerfCard";
import { RecentActivityCard } from "./dashboard/RecentActivityCard";
import { PlusIcon } from "./dashboard/parts";

const EMPTY_COUNTS: StatusCounts = {
  interested: 0, applied: 0, oa: 0, interview: 0, offer: 0, rejected: 0, total: 0,
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [actions, setActions] = useState<NextAction[]>([]);
  const [actionsLoading, setActionsLoading] = useState(true);
  const [counts, setCounts] = useState<StatusCounts | null>(null);
  const [rates, setRates] = useState<FunnelRates | null>(null);
  const [recent, setRecent] = useState<ApplicationRow[]>([]);
  const [weekly, setWeekly] = useState<WeekBucket[]>([]);
  const [perf, setPerf] = useState<ResumeVersionPerf[]>([]);
  const [referral, setReferral] = useState<ReferralStats | null>(null);
  const [strategy, setStrategy] = useState<Strategy | null>(null);
  const [loadingStrategy, setLoadingStrategy] = useState(false);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [message, setMessage] = useState("");
  const [metricsError, setMetricsError] = useState("");
  const [actionsError, setActionsError] = useState("");
  const [metricsLoading, setMetricsLoading] = useState(true);

  const loadMetrics = useCallback(async () => {
    // Independent queries — run together so the page waits for the slowest one,
    // not the sum of all of them (each is a network round trip on the web app).
    const [c, r, apps, w, p, ref, rem] = await Promise.all([
      getStatusCounts(),
      getFunnelRates(),
      listApplications(),
      getWeeklyApplications(8),
      getResumeVersionPerformance(),
      getReferralStats(),
      getReminders(),
    ]);
    setCounts(c);
    setRates(r);
    setRecent(apps.slice(0, 6));
    setWeekly(w);
    setPerf(p);
    setReferral(ref);
    setReminders(rem);
    notifyNewReminders(rem);
  }, []);

  const refreshMetrics = useCallback(async () => {
    setMetricsLoading(true);
    try {
      await loadMetrics();
      setMetricsError("");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setMetricsError(msg);
      reportError("dashboard: metrics", e);
    } finally {
      setMetricsLoading(false);
    }
  }, [loadMetrics]);

  const refreshActions = useCallback(() => {
    setActionsLoading(true);
    getNextActions()
      .then((next) => { setActions(next); setActionsError(""); })
      .catch((e) => {
        setActionsError(e instanceof Error ? e.message : String(e));
        reportError("dashboard: next actions", e);
      })
      .finally(() => setActionsLoading(false));
  }, []);

  useEffect(() => {
    refreshMetrics();

    // Next best actions load separately (the feed fetch is large) so the rest renders first.
    refreshActions();
  }, [refreshMetrics, refreshActions]);

  // Refresh metrics when the browser extension records a job while this page is open.
  useEffect(() => {
    const onRecorded = () => refreshMetrics();
    window.addEventListener(APP_RECORDED_EVENT, onRecorded);
    return () => window.removeEventListener(APP_RECORDED_EVENT, onRecorded);
  }, [refreshMetrics]);

  async function loadStrategy() {
    setLoadingStrategy(true);
    try {
      setStrategy(await getStrategyRecommendation());
      setMessage("");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingStrategy(false);
    }
  }

  const c = counts ?? EMPTY_COUNTS;
  const appliedDenom = c.total - c.interested;

  const header = (
    <div className="page-header">
      <div>
        <h1>Dashboard</h1>
        <p>Your internship search at a glance.</p>
      </div>
      <div className="header-actions">
        <button type="button" className="btn" onClick={() => navigate("/internships")}>Import from feed</button>
        <button type="button" className="btn primary" onClick={() => navigate("/applications")}>
          <PlusIcon /> Add application
        </button>
      </div>
    </div>
  );

  if (metricsLoading && counts === null) {
    return (
      <div className="dash">
        {header}
        <LoadingState title="Loading dashboard" detail="Pulling your tracker, reminders, and funnel metrics into view." />
      </div>
    );
  }

  if (metricsError && counts === null) {
    return (
      <div className="dash">
        {header}
        <ErrorState
          title="Couldn't load dashboard"
          detail={metricsError}
          action={<button type="button" onClick={refreshMetrics}>Retry</button>}
        />
      </div>
    );
  }

  return (
    <div className="dash">
      {header}
      {message && <PageNotice kind="error">{message}</PageNotice>}
      {metricsError && counts !== null && <PageNotice kind="error">Couldn't refresh dashboard: {metricsError}</PageNotice>}

      {reminders.length > 0 && (
        <div className="reminders">
          <span className="eyebrow">Due soon</span>
          {reminders.map((r) => (
            <span className="rem" key={r.key}><i /><b>{r.title}</b><span>{r.detail}</span></span>
          ))}
        </div>
      )}

      <LiveNowWidget onSeeAll={() => navigate("/radar")} />

      <PipelineCard c={c} onOpen={() => navigate("/applications")} />

      {/* ============ ROW: actions + strategy ============ */}
      <div className="grid-2" style={{ marginBottom: 16 }}>
        <NextActionsCard actions={actions} loading={actionsLoading} error={actionsError} onRetry={refreshActions} onGo={navigate} />
        <StrategyCard strategy={strategy} loading={loadingStrategy} onGenerate={loadStrategy} />
      </div>

      <WeeklyCheckInCard onOpen={() => navigate("/report")} />

      <DiagnosticsInsight onOpen={() => navigate("/diagnostics")} />

      <PrepWidget onOpen={() => navigate("/prep-engine")} />

      {/* ============ ROW: weekly + rates ============ */}
      <div className="grid-2" style={{ marginBottom: 16 }}>
        <WeeklyChartCard weekly={weekly} />
        <ConversionRatesCard rates={rates} referral={referral} appliedDenom={appliedDenom} />
      </div>

      {/* ============ ROW: résumé perf + recent ============ */}
      <div className="grid-2">
        <ResumePerfCard perf={perf} onOpenResumes={() => navigate("/resumes")} />
        <RecentActivityCard recent={recent} onOpenApplications={() => navigate("/applications")} />
      </div>
    </div>
  );
}
