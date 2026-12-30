import { useNavigate } from "react-router-dom";
import { openExternal } from "../../lib/open";
import { MAX_DESCRIPTION_CHARS } from "../../listings/description";
import { leadSentence, parseDuties } from "../../listings/parse";
import type { JdMatch } from "../../listings/match";
import type { Eligibility } from "../../listings/eligibility";
import type { RankedListing } from "../../listings/types";
import CompanyLogo from "../../components/CompanyLogo";
import { IC_BOLT, IC_CHECK, IC_CHEV, IC_CLOCK, IC_DASH, IC_DOC, IC_EXT, IC_INFO } from "./icons";
import { STAGES, jobTypeOf, postedAgo, shortLocations } from "./format";

interface JobDetailProps {
  selected: RankedListing | null;
  /** Whether the selected listing is already saved to the tracker. */
  isSaved: boolean;
  /** Whether the selected listing has a tracker row. */
  tracked: boolean;
  /** Tracker stage index, -1 when not tracked. */
  selStage: number;
  selElig: Eligibility | null;
  descLoading: boolean;
  selDesc: string | undefined;
  descErr: string | undefined;
  descExpanded: boolean;
  effMatch: JdMatch | null;
  onExpandDescription: () => void;
  onSave: (l: RankedListing) => void;
  onApply: (l: RankedListing) => void;
  onRedescribe: (url: string) => void;
}

export function JobDetail({
  selected, isSaved, selStage, tracked, selElig, descLoading, selDesc, descErr, descExpanded, effMatch,
  onExpandDescription, onSave, onApply, onRedescribe,
}: JobDetailProps) {
  const navigate = useNavigate();
  return (
    <section className="detail">
      {selected && (
        <>
          <div className="detail-head">
            <div className="tabs"><button type="button" className="on">Overview</button></div>
            <div className="actions">
              <button type="button" className={"secondary" + (isSaved ? " is-on" : "")} onClick={() => onSave(selected)}>
                {isSaved && IC_CHECK} {isSaved ? "Saved" : "Save"}
              </button>
              <button type="button" className="secondary" onClick={() => navigate(`/packet?job=${encodeURIComponent(selected.id)}`)}>Prepare</button>
              <button type="button" onClick={() => onApply(selected)}>{IC_BOLT} Apply with autofill</button>
            </div>
          </div>
          <div className="detail-body">
            <div className="pillrow">
              <span className="pill">{selected.season ?? "Internship"}</span>
              {selected.isNew && <span className="pill live">Recently posted</span>}
            </div>
            <h1>{selected.title}</h1>
            <div className="sub">{selected.company} · {postedAgo(selected.datePosted)}</div>

            <div className="orgcard">
              <CompanyLogo company={selected.company} />
              <div>
                <div className="nm">{selected.company}</div>
                <div className="meta">{jobTypeOf(selected.title)}{selected.locations[0] ? ` · ${selected.locations[0]}` : ""}</div>
              </div>
              <button type="button" className="secondary" onClick={() => openExternal(selected.url)}>Open posting</button>
            </div>

            <div className="rail">
              <div className="rail-top">
                <span className="lbl">Your status</span>
                <em>{tracked ? STAGES[selStage] ?? "Tracked" : "Not started"}</em>
              </div>
              <div className="stages">
                {STAGES.map((s, k) => (
                  <div key={s} className={"stage " + (k < selStage ? "done" : k === selStage ? "now" : "")}>
                    <i /><span>{s}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid">
              <div className="cell"><span className="lbl">Location</span><b>{shortLocations(selected.locations)}</b>{selected.remote ? <span className="cell-note">Remote available</span> : null}</div>
              <div className="cell"><span className="lbl">Compensation</span><b className={selected.salary ? "" : "unknown"}>{selected.salary ?? "Not listed"}</b></div>
              <div className="cell"><span className="lbl">Season</span><b>{selected.season ?? "—"}</b>{selected.season ? <span className="cell-note">{selected.seasonInferred ? "Inferred — verify" : "Confirmed"}</span> : null}</div>
              <div className="cell"><span className="lbl">Visa sponsorship</span><b className={selected.sponsorshipOk ? "" : "neg"}>{selected.sponsorship ?? "Not stated"}</b><span className="cell-note">Estimate — confirm in JD</span></div>
              <div className="cell"><span className="lbl">Posted</span><b>{postedAgo(selected.datePosted) || "—"}</b></div>
              <div className="cell"><span className="lbl">Source</span><b>{selected.source}</b></div>
            </div>

            {selElig && selElig.level !== "unknown" && (
              <div className={`elig elig-${selElig.level}`}>
                <div className="elig-head">
                  <span className="elig-badge">{selElig.label}</span>
                  <span className="lbl">Eligibility · estimate</span>
                </div>
                <ul className="elig-reasons">
                  {selElig.reasons.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
            )}
            {selElig?.level === "unknown" && (
              <p className="muted-note mb-md">{selElig.reasons[0]} <button type="button" className="pop-clear" onClick={() => navigate("/profile")}>Set it</button></p>
            )}

            {descLoading ? (
              <><h2>About the role</h2><p className="hint">Loading description from the posting…</p></>
            ) : (() => {
              const desc = selDesc;
              const long = !!desc && desc.length > 600; // only long JDs get the clamp + read-more
              const truncated = !!desc && desc.length >= MAX_DESCRIPTION_CHARS;
              const lead = desc ? leadSentence(desc) : "";
              const duties = desc ? parseDuties(desc) : [];
              const req = effMatch && effMatch.matched.length + effMatch.missing.length > 0 ? effMatch : null;
              const age = selected.datePosted ? postedAgo(selected.datePosted).replace(/^Posted /, "") : "";
              const signals: { ok: boolean; b: string; s: string }[] = [];
              if (selected.season || selected.locations[0]) signals.push({ ok: true, b: `${selected.season ?? jobTypeOf(selected.title)}${selected.locations[0] ? `, ${selected.locations[0]}` : ""}`, s: "From the feed listing — matches your filters" });
              if (age) signals.push({ ok: true, b: `Posted ${age}`, s: "One of the fresher listings in your feed" });
              signals.push({ ok: false, b: "Requirements unknown", s: `Readiness (${selected.score}) is estimated from the title alone — treat it as a guess, not a score` });
              if (!selected.salary || !selected.sponsorshipOk) signals.push({ ok: false, b: "Compensation / sponsorship not stated", s: "Check the posting before you spend an hour on the form" });
              return (
                <div className="rolebody">
                  {desc ? (
                    <>
                      {lead && <blockquote className="rb-pull"><p>{lead}</p><span className="eyebrow src">Pulled from the posting</span></blockquote>}
                      <div className="rb-shead"><h3>About the role</h3><span className="rule" /></div>
                      <div className={"rb-copy" + (long && !descExpanded ? " clamped" : "")}>
                        {desc.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}
                      </div>
                      {long && !descExpanded && <button type="button" className="rb-more" onClick={() => onExpandDescription()}>Read the full description {IC_CHEV}</button>}
                      {duties.length >= 3 && (
                        <>
                          <div className="rb-shead"><h3>What you'll do</h3><span className="rule" /></div>
                          <ul className="rb-duties">{duties.map((d, i) => <li key={i}><span className="n">{i + 1}</span><span className="tx">{d}</span></li>)}</ul>
                        </>
                      )}
                      {req && (
                        <>
                          <div className="rb-shead">
                            <h3>Requirements</h3><span className="rule" />
                            <span className="rb-count good">{req.matched.length} of {req.matched.length + req.missing.length} met</span>
                            <button type="button" className="act" onClick={() => navigate("/resumes")}>Edit résumé</button>
                          </div>
                          <ul className="rb-reqs">
                            {req.matched.slice(0, 8).map((s) => (
                              <li key={`h-${s}`}><span className="mk hit">{IC_CHECK}</span><span className="tx"><b>{s}</b><span>Found on your résumé</span></span></li>
                            ))}
                            {req.missing.slice(0, 8).map((s) => (
                              <li key={`g-${s}`} className="gap"><span className="mk gap">{IC_DASH}</span><span className="tx"><b>{s}</b></span><button type="button" className="add" onClick={() => navigate("/bullets")}>Add</button></li>
                            ))}
                          </ul>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="rb-shead"><h3>About the role</h3><span className="rule" /></div>
                      <div className="rb-thin">
                        <span className="ic">{IC_INFO}</span>
                        <div className="bd">
                          <b>{descErr ? "Couldn't fetch the description" : "The feed didn't carry a description"}</b>
                          <p>{descErr ?? `${selected.source} gave us the role, company, and location. What the posting says about requirements lives on ${selected.company}'s site — here are two ways to get it.`}</p>
                          <div className="acts">
                            <button type="button" className="rb-btn warnp" onClick={() => openExternal(selected.url)}>Open the posting {IC_EXT}</button>
                            <button type="button" className="rb-btn warns" onClick={() => navigate("/chat")}>Have AI Chat summarise it</button>
                          </div>
                        </div>
                      </div>
                      <div className="rb-shead"><h3>What we can tell you</h3><span className="rule" /><span className="rb-count">{signals.length} signals</span></div>
                      <ul className="rb-known">
                        {signals.map((sig, i) => (
                          <li key={i} className={sig.ok ? "" : "gap"}><span className={"mk " + (sig.ok ? "hit" : "gap")}>{sig.ok ? IC_CHECK : IC_DASH}</span><span className="tx"><b>{sig.b}</b><span>{sig.s}</span></span></li>
                        ))}
                      </ul>
                    </>
                  )}
                  <div className="rb-prov">
                    <span className="r">{IC_DOC}Source <b>{selected.source}</b></span>
                    {age ? <span className="r">{IC_CLOCK}Posted <b>{age}</b></span> : null}
                    {truncated && <span className="r">{IC_INFO}Truncated — <button type="button" className="rep" onClick={() => openExternal(selected.url)}>read the rest on the posting</button></span>}
                    <span className="spacer" />
                    <button type="button" className="rep" onClick={() => onRedescribe(selected.url)} disabled={descLoading}>
                      {descLoading ? "Re-checking…" : "Doesn't look right? Re-check"}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </>
      )}
    </section>
  );
}
