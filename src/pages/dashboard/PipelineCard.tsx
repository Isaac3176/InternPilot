import type { StatusCounts } from "../../db/metrics";
import { STAGE_META, pipelineNote } from "./format";
import { StageAndConv } from "./parts";

export function PipelineCard({ c, onOpen }: { c: StatusCounts; onOpen: () => void }) {
  const stageMax = Math.max(1, ...STAGE_META.map((s) => c[s.k]));
  return (
    <div className="card pipeline">
      <div className="card-head">
        <div>
          <h2>Pipeline</h2>
          <p className="sub">{c.total} tracked roles. Percentages show how many carry from one stage to the next.</p>
        </div>
        <button type="button" className="btn small" onClick={() => onOpen()}>Open applications</button>
      </div>
      <div className="stages">
        {STAGE_META.map((s, i) => {
          const n = c[s.k];
          const next = STAGE_META[i + 1];
          const conv = next ? (n > 0 ? Math.round((c[next.k] / n) * 100) : null) : undefined;
          return (
            <StageAndConv
              key={s.k}
              n={n}
              label={s.lb}
              fill={(n / stageMax) * 100}
              colorVar={s.v}
              conv={conv}
            />
          );
        })}
      </div>
      <div className="pipeline-foot">
        <span className="closed">
          <span className="dot" />Closed out: <b>{c.rejected}</b> rejected{c.total ? ` of ${c.total}` : ""}
        </span>
        <span className="note">{pipelineNote(c)}</span>
      </div>
    </div>
  );
}
