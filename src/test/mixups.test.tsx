import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AtlasContextProvider } from '@/data/atlas';
import { TRICKS } from '@/data/tricks';
import { loadTestAtlas } from './fixtures';
import { emptyProgress, mergeProgress, progressSnapshot, useProgress } from '@/state/progress';
import { PAIR_PASS, PAIR_ROUND, addMixup, detectMixup, mergeMixups, mixupList, mixupsFromHistory, pairIds, pairKey, pairOf, pairRound, type Mixups } from '@/lib/mixups';
import { seeded } from '@/lib/random';
import { ChoiceQuestion } from '@/components/quiz/Questions';
import { MixupHint } from '@/components/quiz/MixupHint';
import MixupsPage from '@/pages/Mixups';
import type { ChoiceQ } from '@/lib/quiz/types';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: null }) }));
vi.mock('@/lib/sound', () => ({ sfx: { correct: () => {}, wrong: () => {}, finish: () => {}, unlock: () => {} } }));
vi.mock('@/components/map/WorldMap', async (original) => ({
  ...(await original<typeof import('@/components/map/WorldMap')>()),
  WorldMap: ({ marks, onCountryClick }: { marks?: Record<string, string>; onCountryClick?: (id: string) => void }) => (
    <div data-testid="map" data-target={Object.keys(marks ?? {}).filter((k) => marks![k] === 'target').join(',')}>
      {['SVK', 'SVN', 'AUT'].map((id) => <button key={id} data-testid={`map-${id}`} onClick={() => onCountryClick?.(id)} />)}
    </div>
  ),
}));

const atlas = loadTestAtlas();
const wrap = (ui: JSX.Element, path = '/mixups') => render(<AtlasContextProvider value={atlas}><MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter></AtlasContextProvider>);
beforeEach(() => { cleanup(); localStorage.clear(); useProgress.getState().replace(emptyProgress()); });

describe('recognising mix-ups', () => {
  const wrong = (items: string[], picked?: string, given = '') => detectMixup(atlas, { items }, { correct: false, picked, given });
  it('sees which country was taken for which', () => {
    expect(wrong(['flag:SVK'], 'SVN')).toEqual({ key: 'SVK~SVN', skill: 'flag' });
    expect(wrong(['cap:SVN'], undefined, 'Bratislava')).toEqual({ key: 'SVK~SVN', skill: 'cap' });
    expect(wrong(['loc:SVN'], undefined, 'Slovakia')).toEqual({ key: 'SVK~SVN', skill: 'loc' });
  });
  it('ignores right answers, facts, distances and answers that are no country', () => {
    expect(detectMixup(atlas, { items: ['flag:SVK'] }, { correct: true, picked: 'SVK', given: '' })).toBeNull();
    expect(wrong(['fact:SVK'], 'SVN')).toBeNull();
    expect(wrong(['fact:SVK', 'fact:SVN'], 'SVN')).toBeNull();
    expect(wrong(['cap:SVK'], undefined, '340 km ernaast')).toBeNull();
    expect(wrong(['loc:SVK'], 'SVK')).toBeNull();
    expect(wrong(['loc:SVK'], 'GRL')).toBeNull();
  });
  it('reads earlier quizzes, in both languages', () => {
    const m = mixupsFromHistory(atlas, [
      { ts: 20, mistakes: [{ key: 'cap:SVK', given: 'Ljubljana' }, { key: 'pin:x', given: 'Peru' }] },
      { ts: 10, mistakes: [{ key: 'flag:SVN', given: 'Slovakia' }] },
    ]);
    expect(m).toEqual({ 'SVK~SVN': { n: 2, ts: 20, s: 'cap' } });
  });
  it('keeps the first counted mix-up together with the history', () => {
    useProgress.setState({ quizzes: [{ ts: 5, mistakes: [{ key: 'flag:SVN', given: 'Slowakije' }] }] as never });
    useProgress.getState().addMixup(atlas, 'SVK~SVN', 'loc');
    expect(useProgress.getState().mixups!['SVK~SVN']).toMatchObject({ n: 2, s: 'loc' });
  });
});

describe('the list of pairs', () => {
  it('shows a known trap at once and other pairs from the second time', () => {
    const m: Mixups = { 'SVK~SVN': { n: 1, ts: 1 }, 'BRA~PER': { n: 1, ts: 2 }, 'BRA~JPN': { n: 2, ts: 3 } };
    expect(mixupList(atlas, m).open.map((x) => x.key)).toEqual(['BRA~JPN', 'SVK~SVN']);
  });
  it('moves a passed pair to solved, until it goes wrong again', () => {
    let m: Mixups = { 'SVK~SVN': { n: 1, ts: 1, ok: 2 } };
    expect(mixupList(atlas, m).solved).toHaveLength(1);
    m = addMixup(m, 'SVK~SVN', 'flag', 3);
    expect(mixupList(atlas, m).open).toHaveLength(1);
  });
  it('merges two devices and stays in the synced copy', () => {
    const a: Mixups = { 'SVK~SVN': { n: 3, ts: 5, s: 'flag' } }, b: Mixups = { 'SVK~SVN': { n: 2, ts: 4, s: 'loc', ok: 9 }, 'IRN~IRQ': { n: 1, ts: 1 } };
    expect(mergeMixups(a, b)).toEqual({ 'SVK~SVN': { n: 3, ts: 5, s: 'flag', ok: 9 }, 'IRN~IRQ': { n: 1, ts: 1 } });
    expect(mergeMixups(b, a)).toEqual(mergeMixups(a, b));
    useProgress.setState({ mixups: a });
    expect(mergeProgress(progressSnapshot(), emptyProgress()).mixups).toEqual(a);
    useProgress.getState().reset();
    expect(useProgress.getState().mixups).toBeUndefined();
  });
});

describe('tricks', () => {
  it('are about two different quiz countries, with a sorted key and no em-dash', () => {
    for (const [k, v] of Object.entries(TRICKS)) {
      expect(pairOf(atlas, k), k).not.toBeNull();
      expect(pairKey(...pairIds(k))).toBe(k);
      expect(v.nl && v.en, k).toBeTruthy();
      expect(v.nl + v.en).not.toContain('—');
    }
  });
});

describe('practice round', () => {
  it('asks about both countries equally and never twice the same', () => {
    for (const key of [...Object.keys(TRICKS), 'BRA~JPN', 'NRU~TUV']) {
      const qs = pairRound(atlas, key, seeded(key), 'cap');
      expect(qs, key).toHaveLength(PAIR_ROUND);
      expect(new Set(qs.map((q) => q.kind + q.answer)).size, key).toBe(PAIR_ROUND);
      expect(qs.filter((q) => q.answer === pairIds(key)[0]), key).toHaveLength(PAIR_ROUND / 2);
      expect(qs[0].kind, key).toBe('capital');
      for (const q of qs) if (q.via) {
        const other = pairIds(key).find((x) => x !== q.answer)!;
        expect(atlas.byId.get(q.answer)!.borders).toContain(q.via);
        expect(atlas.byId.get(other)!.borders).not.toContain(q.via);
      }
    }
  });
  it('does not ask which of two identical flags it is', () => {
    for (let i = 0; i < 20; i++) expect(pairRound(atlas, 'ROU~TCD', seeded(`${i}`)).some((q) => q.kind.includes('flag'))).toBe(false);
  });
});

/** The country a question on screen is about. */
function rightAnswer(): string {
  const round = screen.getByTestId('pair-round'), kind = round.dataset.kind!, text = round.querySelector('h2')!.textContent!;
  if (kind === 'flag') return round.querySelector('img')!.getAttribute('src')!.includes('/sk.') ? 'SVK' : 'SVN';
  if (kind === 'map') return screen.getByTestId('map').dataset.target!;
  if (kind === 'capital') return text.includes('Bratislava') ? 'SVK' : 'SVN';
  if (kind === 'neighbour') return /Italië|Kroatië/.test(text) ? 'SVN' : 'SVK';
  if (kind === 'shape') return round.querySelector('[role=img] path')!.getAttribute('d') === shapes.SVK ? 'SVK' : 'SVN';
  return text.includes('Slowakije') ? 'SVK' : 'SVN';
}
const shapes: Record<string, string> = {};
function play(wrongs: number) {
  fireEvent.click(screen.getByTestId('pair-start'));
  for (let i = 0; i < PAIR_ROUND; i++) {
    const right = rightAnswer(), choose = i < wrongs ? (right === 'SVK' ? 'SVN' : 'SVK') : right;
    const map = screen.getByTestId('pair-round').dataset.kind === 'find';
    if (map) { fireEvent.click(screen.getByTestId('map-AUT')); expect(screen.queryByTestId('pair-continue')).toBeNull(); }
    fireEvent.click(screen.getByTestId(`${map ? 'map' : 'pick'}-${choose}`));
    if (i < wrongs) expect(screen.getByTestId('pair-trick')).toHaveTextContent('VENetië');
    fireEvent.click(screen.getByTestId('pair-continue'));
  }
}

describe('page', () => {
  beforeEach(async () => {
    const { Silhouette } = await import('@/components/map/Silhouette');
    for (const id of ['SVK', 'SVN']) {
      const v = render(<AtlasContextProvider value={atlas}><Silhouette id={id} size={200} /></AtlasContextProvider>);
      shapes[id] = v.container.querySelector('path')!.getAttribute('d')!;
      v.unmount();
    }
  });
  it('lists your pairs, and known traps when there are none', () => {
    wrap(<MixupsPage />);
    expect(screen.getByTestId('mixups-open')).toHaveTextContent('Je verwisselt nu geen landen');
    expect(screen.getByTestId('mixups-classics').querySelectorAll('a')).toHaveLength(6);
    cleanup();
    useProgress.setState({ mixups: { 'SVK~SVN': { n: 2, ts: 1, s: 'flag' } } });
    wrap(<MixupsPage />);
    expect(screen.getByTestId('pair-SVK~SVN')).toHaveTextContent('Slowakije en Slovenië2 keer verwisseld · Vlaggen');
  });
  it('explains the pair and ticks it off after a good round', () => {
    useProgress.setState({ mixups: { 'SVK~SVN': { n: 2, ts: 1, s: 'flag' } } });
    wrap(<MixupsPage />, '/mixups?pair=SVN~SVK');
    expect(screen.getByTestId('pair-trick')).toHaveTextContent('VENetië');
    expect(screen.getByTestId('pair-compare')).toHaveTextContent('Ljubljana');
    play(PAIR_ROUND - PAIR_PASS);
    expect(screen.getByTestId('pair-result')).toHaveTextContent('Uit elkaar gehaald!');
    const s = useProgress.getState();
    expect(mixupList(atlas, s.mixups!).solved).toHaveLength(1);
    expect(s.xp).toBe(PAIR_PASS * 3 + 10);
  });
  it('keeps the pair open after two mistakes', () => {
    useProgress.setState({ mixups: { 'SVK~SVN': { n: 2, ts: 1 } } });
    wrap(<MixupsPage />, '/mixups?pair=SVK~SVN');
    play(2);
    expect(screen.getByTestId('pair-result')).toHaveTextContent('Nog niet helemaal');
    expect(mixupList(atlas, useProgress.getState().mixups!).open).toHaveLength(1);
  });
  it('shows the difference from the data for a pair without a trick', () => {
    wrap(<MixupsPage />, '/mixups?pair=BRA~PER');
    expect(screen.getByTestId('pair-trick')).toHaveTextContent('Het verschil');
    expect(screen.getByTestId('pair-trick')).toHaveTextContent('Brazilië ligt ten');
  });
});

describe('in a quiz', () => {
  const q: ChoiceQ = { id: 'q', kind: 'choice', skill: 'flag', items: ['flag:SVK'], title: '', prompt: { type: 'text' }, answer: 'SVK', options: ['SVK', 'SVN', 'AUT', 'HUN'].map((id) => ({ id, label: atlas.byId.get(id)!.name.nl })) };
  it('passes on the chosen country and offers the pair on the results', () => {
    const onAnswer = vi.fn();
    wrap(<ChoiceQuestion q={q} onAnswer={onAnswer} answered={false} practice={false} difficulty="medium" regionFocus={null} physGeoms={null} onSkip={() => {}} />);
    fireEvent.click(screen.getByText('Slovenië'));
    const r = onAnswer.mock.calls[0][0];
    expect(detectMixup(atlas, q, r)).toEqual({ key: 'SVK~SVN', skill: 'flag' });
    useProgress.getState().addMixup(atlas, 'SVK~SVN', 'flag');
    wrap(<MixupHint done={[{ q, r }]} />);
    expect(screen.getByTestId('mixup-hint').querySelector('a')).toHaveAttribute('href', '/mixups?pair=SVK~SVN');
  });
});
