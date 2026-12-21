import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Quizzes, { QUIZ_GROUPS, ORDER } from '@/pages/Quizzes';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { MODE_META } from '@/lib/quiz/types';
import { emptyProgress, useProgress } from '@/state/progress';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: null }) }));

beforeEach(() => {
  cleanup();
  useProgress.getState().replace(emptyProgress());
});

const page = () => render(<AtlasContextProvider value={loadTestAtlas()}><MemoryRouter initialEntries={['/quizzes']}><Quizzes /></MemoryRouter></AtlasContextProvider>);

describe('quiz page layout', () => {
  it('lists every quiz type exactly once, in its group', () => {
    expect([...ORDER].sort()).toEqual(Object.keys(MODE_META).sort());
    expect(new Set(ORDER).size).toBe(ORDER.length);
    page();
    for (const g of QUIZ_GROUPS) {
      const box = screen.getByTestId(`quiz-group-${g.id}`);
      for (const m of g.modes) expect(within(box).getByTestId(`mode-${m}`)).toBeTruthy();
    }
    // the basics come first, the mixed challenges last
    expect(QUIZ_GROUPS[0].modes).toContain('find-country');
    expect(QUIZ_GROUPS.at(-1)!.modes).toEqual(expect.arrayContaining(['blitz', 'master', 'all-countries']));
    // Miguel's choice: the quizzes come first, then the bosses, then the special games
    const order = ['quiz-group-basics', 'boss-list', 'games-row'].map((id) => screen.getByTestId(id));
    expect(order[0].compareDocumentPosition(order[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(order[1].compareDocumentPosition(order[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('greys out regions without questions instead of starting an empty quiz', () => {
    page();
    fireEvent.click(screen.getByTestId('mode-border'));
    fireEvent.click(screen.getByRole('button', { name: 'Vrij spelen' }));
    const dialog = screen.getByRole('dialog');
    // Border Challenge needs land borders: Oceania has none between its countries
    expect((within(dialog).getByRole('button', { name: 'Oceanië' }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(dialog).getByRole('button', { name: 'Europa' }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByTestId('region-empty')).toBeNull();
  });
});
