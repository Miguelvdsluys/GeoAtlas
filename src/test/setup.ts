import '@testing-library/jest-dom/vitest';

// jsdom has no layout or scrolling; browser viewport tests verify actual scrolling.
import { vi } from 'vitest';
window.scrollTo = vi.fn();

// jsdom has no ResizeObserver, which every map uses. Without it a test fails only when a random question shows a map.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
