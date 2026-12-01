import { FAMILY_LABEL, type ResumePick } from "../apply/resumePicker";

const CONFIDENCE: Record<ResumePick["confidence"], { label: string; cls: string; note?: string }> = {
  clear: { label: "Clear pick", cls: "clear" },
  close: { label: "Close call", cls: "close", note: "Your résumés score within a few points — either works; skim the missing skills to decide." },
  guess: { label: "Best guess", cls: "guess", note: "Not enough to go on — add the job description, and résumé text in Resume Center." },
};

/** Ranked résumé fit for one job: role focus, confidence, and per-résumé reasons and skills. */
export default function ResumePickResult({ pick }: { pick: ResumePick }) {
  if (!pick.best) return <p className="hint">Add a résumé version above to get a recommendation.</p>;
  const conf = CONFIDENCE[pick.confidence];
  return (
    <div className="rpick">
      <div className="rpick-job">
        <span>This role looks <b>{FAMILY_LABEL[pick.job.family].toLowerCase()}</b> — {pick.job.reason}.</span>
        <span className={`rpick-conf ${conf.cls}`}>{conf.label}</span>
      </div>
      {conf.note && <p className="hint">{conf.note}</p>}
      <ol className="rpick-list">
        {pick.ranked.map((f, i) => (
          <li key={f.resume.id} className={i === 0 ? "best" : ""}>
            <div className="rpick-head">
              <b>{f.resume.name}</b>
              {i === 0 && <span className="rpick-badge">Use this</span>}
              <span className="rpick-score mono">{f.score}%</span>
            </div>
            <div className="rpick-bar"><span style={{ width: `${f.score}%` }} /></div>
            <ul className="rpick-reasons">{f.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            {(f.matched.length > 0 || f.missing.length > 0) && (
              <div className="tag-list">
                {f.matched.slice(0, 8).map((s) => <span className="tag hit" key={`m-${s}`}>{s}</span>)}
                {f.missing.slice(0, 6).map((s) => <span className="tag miss" key={`x-${s}`} title="In the posting, not on this résumé">{s}</span>)}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
