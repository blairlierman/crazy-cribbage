import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export interface Settings {
  reduceMotion: boolean;
}

export const DEFAULT_SETTINGS: Settings = { reduceMotion: false };
const STORAGE_KEY = '@crazy-cribbage/settings';

export async function loadSettings(): Promise<Settings> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (!stored) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(stored) as Partial<Settings> | null;
    return { reduceMotion: parsed?.reduceMotion === true };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

interface SettingsContextValue {
  settings: Settings;
  setReduceMotion: (value: boolean) => void;
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  setReduceMotion: () => undefined,
});

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const changedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void loadSettings().then((loaded) => {
      if (!cancelled && !changedRef.current) setSettings(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setReduceMotion = useCallback((value: boolean) => {
    changedRef.current = true;
    setSettings((current) => {
      const next = { ...current, reduceMotion: value };
      void saveSettings(next).catch(() => undefined);
      return next;
    });
  }, []);

  const value = useMemo(() => ({ settings, setReduceMotion }), [settings, setReduceMotion]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  return useContext(SettingsContext);
}
