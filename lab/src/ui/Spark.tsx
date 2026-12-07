/** A tiny sparkline (inline SVG). uPlot comes with the Error Dashboard; this keeps tools light. */
export function Spark({ values, color = 'var(--lapis)', height = 36, width = 120 }: { values: number[]; color?: string; height?: number; width?: number }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * width},${height - 4 - ((v - min) / span) * (height - 8)}`).join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" style={{ overflow: 'visible' }}>
      <polyline points={pts} fill="none" stroke={color} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
    </svg>
  );
}

export function MetricTile({ label, value, unit, before, lowerIsBetter = true, series, empty }: {
  label: string; value: number | undefined; unit?: string; before?: number; lowerIsBetter?: boolean; series?: number[]; empty?: string;
}) {
  const better = value !== undefined && before !== undefined && (lowerIsBetter ? value < before : value > before);
  const worse = value !== undefined && before !== undefined && (lowerIsBetter ? value > before : value < before);
  return (
    <div class="card stat">
      <div class="overline">{label}</div>
      {value === undefined ? (
        <>
          <div class="num faint">–</div>
          <div class="empty">{empty ?? 'No data yet'}</div>
        </>
      ) : (
        <div class="num">{Number.isInteger(value) ? value : value.toFixed(value < 10 ? 1 : 0)}{unit && <span class="unit">{unit}</span>}</div>
      )}
      {before !== undefined && value !== undefined && (
        <div class="small" style={{ color: better ? 'var(--success)' : worse ? 'var(--danger)' : 'var(--ink-3)' }}>
          {better ? '↓' : worse ? '↑' : '='} from {before.toFixed(1)}
        </div>
      )}
      {series && <Spark values={series} color="var(--accent)" />}
    </div>
  );
}
