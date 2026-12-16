import { describe, expect, it } from 'vitest';
import { pinLayers } from '@/components/quiz/Questions';
import type { MapPointQ } from '@/lib/quiz/types';

const q = (item: string) => ({ id: 'x', kind: 'map-point', skill: 'pin', items: [item], title: '', target: { lng: 0, lat: 0, name: '' }, tolerance: 40, pointScore: true }) as unknown as MapPointQ;

describe('pinpoint map layers', () => {
  it('draws lakes when a lake is asked (pin and click questions)', () => {
    expect(pinLayers(q('pin:lake:titicaca'))?.lakes).toBe(true);
    expect(pinLayers(q('phys:lake:baikal'))?.lakes).toBe(true);
  });
  it('draws rivers for rivers, mountains for peaks and ranges, deserts for deserts', () => {
    expect(pinLayers(q('pin:river:danube'))?.rivers).toBe(true);
    expect(pinLayers(q('pin:peak:mont-blanc'))?.ranges).toBe(true);
    expect(pinLayers(q('phys:range:alps'))?.ranges).toBe(true);
    expect(pinLayers(q('phys:desert:sahara'))?.deserts).toBe(true);
    expect(pinLayers(q('pin:island:sicily'))?.rivers).toBe(false);
  });
  it('keeps city and capital maps bare', () => {
    expect(pinLayers(q('pin:city:NLD:Amsterdam'))).toBeUndefined();
    expect(pinLayers(q('cap:NLD'))).toBeUndefined();
  });
});
