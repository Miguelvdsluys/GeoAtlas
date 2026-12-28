export const APP_URL = 'https://geoatlas-game.web.app';

/** Shares text (system share sheet where available, otherwise copied to the clipboard). */
export async function shareText(text: string, url = APP_URL): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator !== 'undefined' && navigator.share) {
    try { await navigator.share({ title: 'GeoAtlas', text, url }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'shared'; }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** One square per question: green correct, yellow partly right, red wrong; rows of five. */
export function scoreGrid(scores: number[]): string {
  const sq = scores.map((s) => (s >= 0.999 ? '🟩' : s > 0 ? '🟨' : '🟥'));
  const rows: string[] = [];
  for (let i = 0; i < sq.length; i += 5) rows.push(sq.slice(i, i + 5).join(''));
  return rows.join('\n');
}

export function resultText(o: { title: string; scores: number[]; correct: number; total: number; accuracy: number; extra?: string; footer?: string }): string {
  const lines = [`🌍 GeoAtlas · ${o.title}`, `${o.correct}/${o.total} · ${Math.round(o.accuracy * 100)}%${o.extra ? ` · ${o.extra}` : ''}`];
  if (o.scores.length && o.scores.length <= 50) lines.push(scoreGrid(o.scores));
  if (o.footer) lines.push(o.footer);
  return lines.join('\n');
}
