/** Radar axis label that wraps multi-word labels over two lines so they fit on narrow screens. */
export function RadarTick({ x, y, textAnchor, payload }: { x?: number; y?: number; textAnchor?: string; payload?: { value: string } }) {
  const words = String(payload?.value ?? '').split(' ');
  const lines = words.length > 1 && words.join(' ').length > 11
    ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
    : [words.join(' ')];
  return (
    <text x={x} y={y} textAnchor={textAnchor as 'start' | 'middle' | 'end'} fontSize={10} fill="rgb(var(--muted))">
      {lines.map((l, i) => <tspan key={i} x={x} dy={i === 0 ? (lines.length > 1 ? -2 : 4) : 12}>{l}</tspan>)}
    </text>
  );
}
