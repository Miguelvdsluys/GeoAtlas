import { geoNaturalEarth1, geoPath } from 'd3-geo';
import type { AtlasData } from '@/data/types';
import { tripPlace } from '@/lib/worldTrip';

const W = 1600, H = 1040;
const NAVY = '#0b1b2b', SEA = '#12303f', LAND = '#35586a', VISITED = '#2bb58a', SAND = '#e9d8b4', ROUTE = '#f0b84d';

/** Shrinks the font until the text fits on one line. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, size: number, font: string) {
  let px = size;
  do { ctx.font = `600 ${px}px ${font}`; px -= 2; } while (px > 18 && ctx.measureText(text).width > max);
  ctx.fillText(text, x, y);
}

/** The route of a trip drawn on a world map, as a picture to share. Null when the browser can't draw it. */
export async function tripImage(atlas: AtlasData, stops: string[], text: { title: string; result: string; detail: string; url: string }): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  await document.fonts?.ready;
  ctx.fillStyle = NAVY; ctx.fillRect(0, 0, W, H);
  const projection = geoNaturalEarth1().fitExtent([[40, 170], [W - 40, H - 90]], { type: 'Sphere' });
  const path = geoPath(projection, ctx);
  ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = SEA; ctx.fill();
  const visited = new Set(stops);
  for (const s of atlas.shapesLo) {
    ctx.beginPath(); path(s);
    ctx.fillStyle = visited.has(s.id) ? VISITED : LAND; ctx.fill();
    ctx.strokeStyle = SEA; ctx.lineWidth = 1; ctx.stroke();
  }
  const places = stops.map((id) => tripPlace(atlas.byId.get(id)!));
  ctx.strokeStyle = ROUTE; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (let i = 1; i < places.length; i++) { ctx.beginPath(); path({ type: 'LineString', coordinates: [places[i - 1], places[i]] }); ctx.stroke(); }
  // home is drawn once, as the start
  places.slice(0, stops[stops.length - 1] === stops[0] ? -1 : undefined).forEach((p, i) => {
    const [x, y] = projection(p)!;
    ctx.beginPath(); ctx.arc(x, y, i ? 7 : 11, 0, 2 * Math.PI);
    ctx.fillStyle = i ? '#fff' : ROUTE; ctx.fill(); ctx.strokeStyle = NAVY; ctx.lineWidth = 3; ctx.stroke();
  });
  ctx.fillStyle = SAND; fitText(ctx, text.title, 48, 68, W - 96, 34, 'Fraunces, Georgia, serif');
  ctx.fillStyle = '#fff'; fitText(ctx, text.result, 48, 134, W - 96, 58, 'Fraunces, Georgia, serif');
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '600 26px Inter, system-ui, sans-serif'; ctx.fillText(text.detail, 48, H - 36);
  ctx.textAlign = 'right'; ctx.fillText(text.url, W - 48, H - 36);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/** Shares the picture through the share sheet, or saves it as a file where that isn't possible. */
export async function shareImage(blob: Blob, filename: string): Promise<void> {
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'GeoAtlas' }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
