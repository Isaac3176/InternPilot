import type { FunnelRates, ReferralStats } from "../../db/metrics";

export function ConversionRatesCard({ rates, referral, appliedDenom }: { rates: FunnelRates | null; referral: ReferralStats | null; appliedDenom: number }) {
  const RATES = [
    { lb: "Response rate", sub: "Applied → any reply", v: rates?.responseRate ?? 0, c: "var(--s-applied)" },
    { lb: "Assessment rate", sub: "Applied → OA", v: rates?.oaRate ?? 0, c: "var(--s-oa)" },
    { lb: "Interview rate", sub: "Applied → interview", v: rates?.interviewRate ?? 0, c: "var(--s-interview)" },
    { lb: "Offer rate", sub: "Applied → offer", v: rates?.offerRate ?? 0, c: "var(--s-offer)" },
    { lb: "Referral rate", sub: "Applications with a contact", v: referral?.rate ?? 0, c: "var(--good)" },
  ];

  return (
      <div className="card">
        <div className="card-head"><div><h2>Conversion rates</h2><p className="sub">Measured against {appliedDenom} application{appliedDenom === 1 ? "" : "s"}.</p></div></div>
        {appliedDenom < 5 && (
          <p className="hint" style={{ marginBottom: 12 }}>Rates get meaningful around 10 applications. These are directional for now.</p>
        )}
        <ul className="rates">
          {RATES.map((r) => (
            <li className="rate" key={r.lb}>
              <span className="lb">{r.lb}<small>{r.sub}</small></span>
              <span className="track"><i style={{ ["--w" as string]: `${r.v}%`, ["--c" as string]: r.c }} /></span>
              <span className={`val${r.v === 0 ? " zero" : ""}`}>{r.v}%</span>
            </li>
          ))}
        </ul>
      </div>
  );
}
