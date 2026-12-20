import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api';
import type { Category, Profile } from '../lib/types';

type AppState = {
  ready: boolean;
  userId: string | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  categories: Category[];
  city: string;
  setCity: (c: string) => void;
};

const Ctx = createContext<AppState | null>(null);
const CITY_KEY = 'selected-city';

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [city, setCityState] = useState('');

  const refreshProfile = useCallback(async () => {
    setProfile(await api.getMyProfile().catch(() => null));
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [id, cats, savedCity] = await Promise.all([
        api.getSessionUserId().catch(() => null),
        api.listCategories().catch(() => []),
        AsyncStorage.getItem(CITY_KEY).catch(() => null),
      ]);
      if (!alive) return;
      setUserId(id);
      setCategories(cats);
      if (savedCity) setCityState(savedCity);
      if (id) setProfile(await api.getMyProfile().catch(() => null));
      if (alive) setReady(true);
    })();
    const off = api.onAuthChange(async (id) => {
      setUserId(id);
      setProfile(id ? await api.getMyProfile().catch(() => null) : null);
    });
    return () => {
      alive = false;
      off();
    };
  }, []);

  const setCity = useCallback((c: string) => {
    setCityState(c);
    AsyncStorage.setItem(CITY_KEY, c).catch(() => {});
  }, []);

  const signOut = useCallback(async () => {
    await api.signOut();
    setUserId(null);
    setProfile(null);
  }, []);

  const value = useMemo(
    () => ({ ready, userId, profile, refreshProfile, signOut, categories, city, setCity }),
    [ready, userId, profile, refreshProfile, signOut, categories, city, setCity],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp fora do AppProvider');
  return v;
}
