/** A tiny sparkline (inline SVG). uPlot comes with the Error Dashboard; this keeps tools light. */
export function Spark({ values, color = 'var(--lapis)', height = 36, width = 120 }: { values: number[]; color?: string; height?: number; width?: number }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * width},${height - 4 - ((v - min) / span) * (height - 8)}`).join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" style={{ overflow: 'visible' }}>
      <polyline points={pts} fill="none" stroke={color} stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
    </svg>
  );
}

export function MetricTile({ label, value, unit, before, lowerIsBetter = true, series }: {
  label: string; value: number | undefined; unit?: string; before?: number; lowerIsBetter?: boolean; series?: number[];
}) {
  const better = value !== undefined && before !== undefined && (lowerIsBetter ? value < before : value > before);
  const worse = value !== undefined && before !== undefined && (lowerIsBetter ? value > before : value < before);
  return (
    <div class="card" style={{ padding: 12 }}>
      <div class="small muted">{label}</div>
      <div style={{ fontSize: '1.6rem', fontWeight: 800 }}>{value === undefined ? '–' : Number.isInteger(value) ? value : value.toFixed(value < 10 ? 1 : 0)}<span class="small muted"> {unit}</span></div>
      {before !== undefined && (
        <div class="small" style={{ color: better ? 'var(--pistachio-ink)' : worse ? 'var(--pomegranate)' : 'var(--muted)' }}>
          {better ? '▼' : worse ? '▲' : '='} vs {before.toFixed(1)} before
        </div>
      )}
      {series && <Spark values={series} />}
    </div>
  );
}
