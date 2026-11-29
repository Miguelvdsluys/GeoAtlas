import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { ChoiceQuestion, TypeQuestion, OrderQuestion } from '@/components/quiz/Questions';
import type { ChoiceQ, TypeQ, OrderQ } from '@/lib/quiz/types';

const atlas = loadTestAtlas();
const wrap = (ui: React.ReactNode) => render(<AtlasContextProvider value={atlas}>{ui}</AtlasContextProvider>);
const common = { answered: false, practice: false, difficulty: 'medium' as const, regionFocus: null, physGeoms: null, onSkip: () => {} };

describe('question components', () => {
  it('multiple choice reports a correct answer', () => {
    const onAnswer = vi.fn();
    const q: ChoiceQ = { id: 'x', kind: 'choice', skill: 'cap', items: ['cap:NLD'], title: 'Hoofdstad?', prompt: { type: 'text' }, answer: 'NLD', optionStyle: 'text',
      options: [{ id: 'BEL', label: 'Brussel' }, { id: 'NLD', label: 'Amsterdam' }, { id: 'DEU', label: 'Berlijn' }] };
    wrap(<ChoiceQuestion q={q} onAnswer={onAnswer} {...common} />);
    fireEvent.click(screen.getByText('Amsterdam'));
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ score: 1, correct: true, expected: 'Amsterdam' }));
  });
  it('keyboard shortcuts select options', () => {
    const onAnswer = vi.fn();
    const q: ChoiceQ = { id: 'y', kind: 'choice', skill: 'cap', items: ['cap:NLD'], title: 'Hoofdstad?', prompt: { type: 'text' }, answer: 'NLD', optionStyle: 'text',
      options: [{ id: 'BEL', label: 'Brussel' }, { id: 'NLD', label: 'Amsterdam' }] };
    wrap(<ChoiceQuestion q={q} onAnswer={onAnswer} {...common} />);
    fireEvent.keyDown(window, { key: '1' });
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ score: 0, correct: false, given: 'Brussel' }));
  });
  it('typed capital answers tolerate typos and accents', () => {
    const onAnswer = vi.fn();
    const q: TypeQ = { id: 'z', kind: 'type', skill: 'cap', items: ['cap:COL'], title: 'Hoofdstad van Colombia?', prompt: { type: 'text' }, accepted: ['Bogotá', 'Bogota'], display: 'Bogota' };
    wrap(<TypeQuestion q={q} onAnswer={onAnswer} {...common} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'bogot' } });
    fireEvent.click(screen.getByText('Controleer'));
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: true }));
  });
  it('ranking can be reordered with buttons and scored', () => {
    const onAnswer = vi.fn();
    const q: OrderQ = { id: 'o', kind: 'order', skill: 'fact', items: [], title: 'Rangschik', ids: ['NLD', 'DEU'], correct: ['DEU', 'NLD'], metric: 'area', values: { NLD: 41850, DEU: 357114 }, unit: 'km²', asc: false };
    wrap(<OrderQuestion q={q} onAnswer={onAnswer} {...common} />);
    fireEvent.click(screen.getAllByLabelText('Omlaag')[0]);
    fireEvent.click(screen.getByText('Controleer'));
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ score: 1, correct: true }));
  });
});
