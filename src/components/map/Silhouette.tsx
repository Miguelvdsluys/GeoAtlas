import { useMemo } from 'react';
import { geoAzimuthalEqualArea, geoCentroid, geoPath } from 'd3-geo';
import { useAtlas } from '@/data/atlas';
import { focusGeometry } from '@/lib/mapUtil';

/** A country outline in a locally centred equal-area projection (no neighbours, no names). */
export function Silhouette({ id, size = 220, rotate = 0, className = '', fill = 'currentColor', stroke, full = false, title }: {
  id: string; size?: number; rotate?: number; className?: string; fill?: string; stroke?: string; full?: boolean; title?: string;
}) {
  const atlas = useAtlas();
  const d = useMemo(() => {
    const s = atlas.shapeById.get(id);
    if (!s) return '';
    const geo = full ? s : focusGeometry(s);
    const [lng, lat] = geoCentroid(geo);
    const proj = geoAzimuthalEqualArea().rotate([-lng, -lat]).fitExtent([[size * 0.08, size * 0.08], [size * 0.92, size * 0.92]], geo);
    return geoPath(proj)(geo) || '';
  }, [atlas, id, size, full]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width="100%" height="100%" className={className} role="img" aria-label={title}>
      <g transform={`rotate(${rotate} ${size / 2} ${size / 2})`}>
        <path d={d} fill={fill} stroke={stroke} strokeWidth={stroke ? 1.2 : 0} strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function Flag({ code, className = '', alt = '' }: { code: string | null | undefined; className?: string; alt?: string }) {
  if (!code) return <span className={`inline-block bg-line ${className}`} />;
  return <img src={`/flags/${code.toLowerCase()}.svg`} alt={alt} loading="lazy" decoding="async" className={`flag-img ${className}`} />;
}
