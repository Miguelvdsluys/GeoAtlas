import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AtlasContextProvider } from '@/data/atlas';
import { PhotoPinQuestion } from '@/components/quiz/PhotoPinQuestion';
import type { MapPointQ } from '@/lib/quiz/types';
import type { WorldMapProps } from '@/components/map/WorldMap';
import { loadTestAtlas } from './fixtures';

let click: WorldMapProps['onMapClick'];
vi.mock('@/components/map/WorldMap', async () => {
  const { forwardRef } = await import('react');
  return { WorldMap: forwardRef((p: WorldMapProps, _ref) => { click = p.onMapClick; return <div data-testid="map" />; }) };
});
afterEach(cleanup);

const q: MapPointQ = {
  id: 'p1', kind: 'map-point', skill: 'pin', items: ['pin:photo:petra'], title: 'Waar is deze foto gemaakt?', target: { lng: 35.452, lat: 30.322, name: 'Petra (Jordanië)' },
  tolerance: 50, pointScore: true, photo: { file: 'photos/petra.jpg', page: 'https://en.wikipedia.org/wiki/Petra', country: 'JOR', fact: 'Uit de rots gehakt.' },
};
const view = (answered: boolean, onAnswer = vi.fn(), onSkip = vi.fn()) => {
  const ui = (a: boolean) => <AtlasContextProvider value={loadTestAtlas()}><PhotoPinQuestion q={q} onAnswer={onAnswer} answered={a} practice={false} difficulty="medium" regionFocus={null} physGeoms={null} onSkip={onSkip} /></AtlasContextProvider>;
  const r = render(ui(answered));
  return { ...r, onAnswer, onSkip, answer: () => r.rerender(ui(true)) };
};
const pin = async (at: [number, number]) => { const { act } = await import('@testing-library/react'); act(() => click!(at)); fireEvent.click(screen.getByRole('button', { name: 'Bevestig locatie' })); };

describe('Waar is deze foto? question', () => {
  it('keeps the place, the fact and the source hidden until the answer', () => {
    const v = view(false);
    expect(v.container.innerHTML).not.toContain('Petra');
    expect(v.container.querySelector('a')).toBeNull();
    v.answer();
    expect(screen.getByTestId('photo-fact').textContent).toContain('Uit de rots gehakt.');
    expect(v.container.querySelector('a')?.getAttribute('href')).toBe(q.photo!.page);
  });
  it('counts a pin in the right country, and gives a far pin nothing', async () => {
    const a = view(false);
    await pin([37, 31]);
    expect(a.onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: true, detail: expect.stringContaining('Juiste land') }));
    cleanup();
    const b = view(false);
    await pin([-100, 40]);
    expect(b.onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: false, score: 0 }));
  });
  it('opens the photo full screen and closes it with Escape', () => {
    view(false);
    fireEvent.click(screen.getByRole('button', { name: 'Foto vergroten' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('asks another photo when this one cannot be loaded', () => {
    const v = view(false);
    fireEvent.error(screen.getByAltText('De foto die je op de kaart moet prikken'));
    expect(v.onSkip).toHaveBeenCalled();
  });
});
