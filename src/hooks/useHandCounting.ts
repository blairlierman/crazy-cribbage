import { useEffect, useMemo, useState } from 'react';
import type { ScoringElement } from '../game/scoring';

export interface CountingSection {
  key: string;
  elements: ScoringElement[] | undefined;
}

export interface CountingStep {
  sectionKey: string;
  element: ScoringElement;
}

export const COUNT_STEP_MS = 1200;

export function flattenCountingSteps(sections: CountingSection[]): CountingStep[] {
  return sections.flatMap((section) =>
    (section.elements ?? []).map((element) => ({ sectionKey: section.key, element })),
  );
}

// Steps through each scoring element in order; `resetKey` restarts the sequence.
export function useHandCounting(
  sections: CountingSection[],
  active: boolean,
  resetKey: unknown,
  stepMs = COUNT_STEP_MS,
) {
  const steps = useMemo(() => flattenCountingSteps(sections), [resetKey, active]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [resetKey, active]);

  useEffect(() => {
    if (!active || index >= steps.length) return;
    const timer = setTimeout(() => setIndex((current) => current + 1), stepMs);
    return () => clearTimeout(timer);
  }, [active, index, steps.length, stepMs]);

  const current = active && index < steps.length ? steps[index] : null;
  const countingIds = useMemo(() => new Set(current?.element.cardIds ?? []), [current]);
  return { current, countingIds, done: !active || index >= steps.length };
}
