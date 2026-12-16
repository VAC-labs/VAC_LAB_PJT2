/** 분석 진행률 도넛 */
export default function Donut({ percent, stage, remain }: { percent: number; stage: string; remain: string }) {
  const r = 54;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div className="donut-wrap" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p)} aria-label={stage}>
      <div className="donut">
        <svg width="148" height="148" viewBox="0 0 148 148" aria-hidden="true">
          <circle cx="74" cy="74" r={r} fill="none" stroke="#e6edf9" strokeWidth="12" />
          <circle
            className="donut-bar"
            cx="74"
            cy="74"
            r={r}
            fill="none"
            stroke="var(--blue)"
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - p / 100)}
            transform="rotate(-90 74 74)"
          />
        </svg>
        <div className="donut-num">
          <strong>{Math.floor(p)}</strong>
          <span>%</span>
        </div>
      </div>
      <p className="donut-stage">{stage}</p>
      <p className="donut-remain">{remain}</p>
    </div>
  );
}
