import { useCallback, useEffect, useMemo, useState } from 'react';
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
  const [progress, setProgress] = useState<{ key: unknown; index: number }>({
    key: resetKey,
    index: 0,
  });
  // Progress from a previous hand is ignored until the new sequence advances.
  const index = progress.key === resetKey ? progress.index : 0;

  useEffect(() => {
    if (!active || index >= steps.length) return;
    const timer = setTimeout(() => setProgress({ key: resetKey, index: index + 1 }), stepMs);
    return () => clearTimeout(timer);
  }, [active, index, steps.length, stepMs, resetKey]);

  const skip = useCallback(
    () => setProgress({ key: resetKey, index: steps.length }),
    [resetKey, steps.length],
  );

  const current = active && index < steps.length ? steps[index] : null;
  const countingIds = useMemo(() => new Set(current?.element.cardIds ?? []), [current]);
  return { current, countingIds, stepIndex: index, skip, done: !active || index >= steps.length };
}
