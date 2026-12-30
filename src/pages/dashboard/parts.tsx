export function StageAndConv({ n, label, fill, colorVar, conv }: { n: number; label: string; fill: number; colorVar: string; conv?: number | null }) {
  return (
    <>
      <div className="stage">
        <div className="bar" style={{ ["--c" as string]: `var(${colorVar})` }}><i style={{ ["--fill" as string]: `${fill}%` }} /></div>
        <span className={`n${n === 0 ? " zero" : ""}`}>{n}</span>
        <span className="lb">{label}</span>
      </div>
      {conv !== undefined && (
        <div className="conv">
          <b className={conv === null || conv === 0 ? "dim" : ""}>{conv === null ? "—" : `${conv}%`}</b>
          <ArrowIcon />
        </div>
      )}
    </>
  );
}

export function PerfRate({ rate, colorVar }: { rate: number; colorVar: string }) {
  return (
    <span className="perf-rate">
      <span className="track"><i style={{ ["--w" as string]: `${rate}%`, ["--c" as string]: `var(${colorVar})` }} /></span>
      <span>{rate}%</span>
    </span>
  );
}

export function PlusIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>;
}
export function ArrowIcon() {
  return <svg width="15" height="10" viewBox="0 0 15 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M1 5h11M9 2l3.5 3L9 8" /></svg>;
}
