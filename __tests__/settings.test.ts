const storage = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => storage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      storage.set(key, value);
    }),
  },
}));

import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../src/store/settings';
import { flattenCountingSteps } from '../src/hooks/useHandCounting';

describe('settings', () => {
  beforeEach(() => storage.clear());

  it('defaults Reduce Motion to off and persists changes', async () => {
    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.reduceMotion).toBe(false);
    await saveSettings({ reduceMotion: true });
    expect((await loadSettings()).reduceMotion).toBe(true);
  });

  it('falls back to defaults for corrupt data', async () => {
    storage.set('@crazy-cribbage/settings', 'not json');
    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});

describe('flattenCountingSteps', () => {
  it('orders steps by section and skips missing elements', () => {
    const el = (label: string) => ({ points: 2, label, cardIds: [] });
    const steps = flattenCountingSteps([
      { key: 'a', elements: [el('15 for 2'), el('Pair for 2')] },
      { key: 'b', elements: undefined },
      { key: 'crib', elements: [el('Run of 3 for 3')] },
    ]);
    expect(steps.map((s) => `${s.sectionKey}:${s.element.label}`)).toEqual([
      'a:15 for 2',
      'a:Pair for 2',
      'crib:Run of 3 for 3',
    ]);
  });
});
