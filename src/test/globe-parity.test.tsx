import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { forwardRef } from 'react';
import { AtlasContextProvider } from '@/data/atlas';
import { useSettings } from '@/state/settings';
import type { GlobeProps } from '@/components/map/Globe';
import { climateRaster, paintClimate, resolveColor, thinned } from '@/components/map/globeDraw';
import { FOG } from '@/lib/mapUtil';
import { loadTestAtlas } from './fixtures';
import Atlas from '@/pages/Atlas';

// the canvas globe needs a real browser: here we only look at what the atlas asks it to draw
const atlas = loadTestAtlas();
let props: GlobeProps = {};
vi.mock('@/components/map/Globe', () => ({ Globe: forwardRef(function Globe(p: GlobeProps, _ref) { props = p; return <div data-testid="globe" />; }) }));
vi.mock('@/components/map/WorldMap', async (orig) => ({ ...(await orig<object>()), WorldMap: forwardRef(function WorldMap(_p, _ref) { return <div data-testid="map" />; }) }));

const open = (url: string) => render(<MemoryRouter initialEntries={[url]}><AtlasContextProvider value={atlas}><Atlas /></AtlasContextProvider></MemoryRouter>);

describe('the globe in the atlas does what the flat map does', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    useSettings.setState({ lang: 'nl', showCapitals: false });
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('keeps showing capitals after switching from the map', () => {
    open('/atlas');
    fireEvent.click(screen.getByLabelText('Hoofdsteden tonen'));
    fireEvent.click(screen.getByLabelText('3D-wereldbol'));
    expect(props.showCapitals).toBe(true);
  });

  it('keeps the chosen layer and highlighted feature, and picking a layer stays on the globe', () => {
    open('/atlas?view=3d&layer=climate&f=river:nile');
    expect(props.layer).toBe('climate');
    expect(props.highlightFeature).toBe('river:nile');
    fireEvent.click(screen.getByLabelText('Kaartlagen'));
    fireEvent.click(screen.getByText('Tijdzones'));
    expect(screen.getByTestId('globe')).toBeInTheDocument();
    expect(props.layer).toBe('timezones');
  });

  it('measures distances on the globe', () => {
    open('/atlas?view=3d');
    fireEvent.click(screen.getByLabelText('Afstandsmeter'));
    expect(screen.getByTestId('globe')).toBeInTheDocument();
    expect(props.onCountryClick).toBeUndefined(); // a tap sets a point instead of opening a country
  });

  it('stays on the globe when a continent is chosen', () => {
    open('/atlas?view=3d');
    fireEvent.click(screen.getByRole('button', { name: 'Afrika' }));
    expect(screen.getByTestId('globe')).toBeInTheDocument();
  });
});

describe('globe drawing helpers', () => {
  const css = (n: string) => ({ '--pol-1': '#ffffff', '--land': '#f4efe3' })[n] ?? '#000000';
  it('turns map colours into canvas colours', () => {
    expect(resolveColor('var(--land)', css)).toBe('#f4efe3');
    expect(resolveColor('color-mix(in srgb, var(--pol-1) 40%, #000000)', css)).toBe('#666666');
    expect(resolveColor(FOG, css)).toBe(FOG);
    expect(resolveColor('transparent', css)).toBe('transparent');
  });

  it('paints the climate under the middle of the globe, and nothing outside it', () => {
    const raster = climateRaster({ res: 1, classes: ['Af', 'BWh'], cells: [10, 20, 1] });
    const img = { width: 11, height: 11, data: new Uint8ClampedArray(11 * 11 * 4) } as unknown as ImageData;
    paintClimate(img, raster, 5.5, 5.5, 5, [10.5, 20.5]);
    const px = (x: number, y: number) => [...img.data.slice((y * 11 + x) * 4, (y * 11 + x) * 4 + 4)];
    expect(px(5, 5).slice(0, 3)).toEqual(raster.rgb[1]);
    expect(px(5, 5)[3]).toBeGreaterThan(200);
    expect(px(0, 0)[3]).toBe(0);
  });

  it('thins long lines and keeps both ends', () => {
    const coordinates = Array.from({ length: 50 }, (_, i) => [i, 0]);
    const g = thinned({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } }).geometry as { coordinates: number[][] };
    expect(g.coordinates.length).toBeLessThan(16);
    expect(g.coordinates[0]).toEqual([0, 0]);
    expect(g.coordinates.at(-1)).toEqual([49, 0]);
  });
});
