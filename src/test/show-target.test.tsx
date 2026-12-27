import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { geoPath } from 'd3-geo';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { MapClickQuestion } from '@/components/quiz/Questions';
import { focusGeometry } from '@/lib/mapUtil';
import type { MapClickQ } from '@/lib/quiz/types';

const camera = vi.hoisted(() => ({ flyTo: vi.fn() }));
vi.mock('@/components/map/WorldMap', async (original) => {
  const { forwardRef, useImperativeHandle } = await import('react');
  return {
    ...(await original<typeof import('@/components/map/WorldMap')>()),
    WorldMap: forwardRef(({ markers }: { markers: { label?: string }[] }, ref) => {
      useImperativeHandle(ref, () => camera);
      return <div data-testid="map">{markers.map((m) => m.label).join('|')}</div>;
    }),
  };
});
const { buildProjection, focusBounds } = await import('@/components/map/WorldMap');
const atlas = loadTestAtlas();
const q: MapClickQ = { id: 'q1', kind: 'map-click', skill: 'loc', items: ['loc:FJI'], title: 'Waar ligt Fiji?', target: 'FJI' };
const ui = (showTarget: number) => (
  <AtlasContextProvider value={atlas}>
    <MapClickQuestion q={q} onAnswer={() => {}} answered practice={false} difficulty="medium" regionFocus={null} physGeoms={null} onSkip={() => {}} showTarget={showTarget} />
  </AtlasContextProvider>
);
beforeEach(() => { cleanup(); camera.flyTo.mockClear(); });

describe('show the right country after a wrong answer', () => {
  it('moves the map to the country, every time it is asked', () => {
    const view = render(ui(0));
    expect(camera.flyTo).not.toHaveBeenCalled();
    view.rerender(ui(1));
    expect(camera.flyTo).toHaveBeenLastCalledWith(['FJI'], { maxZoom: 6 });
    view.rerender(ui(2));
    expect(camera.flyTo).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('map')).toHaveTextContent('Fiji');
  });
  it('frames a country on the 180° line on one side of the map, around its marker', () => {
    const projection = buildProjection('naturalEarth', 900, 416);
    const [[x0], [x1]] = focusBounds(atlas.shapeById.get('FJI')!, projection);
    const [x] = projection(atlas.byId.get('FJI')!.centroid)!;
    expect(x1 - x0).toBeLessThan(20);
    expect(x).toBeGreaterThan(x0 - 2);
    expect(x).toBeLessThan(x1 + 2);
  });
  it('leaves the frame of other countries as it was', () => {
    const projection = buildProjection('naturalEarth', 900, 416);
    for (const id of ['NLD', 'FRA', 'AGO', 'IDN', 'USA']) {
      const shape = atlas.shapeById.get(id)!;
      const now = focusBounds(shape, projection).flat(), before = geoPath(projection).bounds(focusGeometry(shape)).flat();
      now.forEach((v, i) => expect(v).toBeCloseTo(before[i], 0));
    }
  });
});
