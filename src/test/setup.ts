import '@testing-library/jest-dom/vitest';

// jsdom has no layout or scrolling; browser viewport tests verify actual scrolling.
import { vi } from 'vitest';
window.scrollTo = vi.fn();
