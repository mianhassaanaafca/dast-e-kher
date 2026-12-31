import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Platform } from 'react-native';
import { PAGE } from './config';
import { createDemoApi } from './demoApi';
import { errorKey, translate, type Key, type Lang } from './i18n';
import { createSupabaseApi } from './supabaseApi';
import type { Api, Me, Part, Place } from './types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;
const api: Api = url && key ? createSupabaseApi(url, key) : createDemoApi();

type T = (key: Key, vars?: Record<string, string | number>) => string;
type App = {
  api: Api;
  me: Me | null;
  lang: Lang;
  rtl: boolean;
  t: T;
  setLang(lang: Lang): void;
  place: Place | null;
  setPlace(place: Place): void;
  toast: string | null;
  notify(text: string): void;
  /** Runs an action and shows a friendly message if it fails. Resolves true on success. */
  attempt(action: () => Promise<unknown>): Promise<boolean>;
  /** Opens sign-in when nobody is signed in. Returns whether it is fine to go on. */
  needAccount(): boolean;
};

/** Whether this person can use the app: the account has a name, male or female and a date of birth, and is not suspended. */
export const canEnter = (me: Me | null | undefined) => !!me?.name && !!me.born && !me.suspended;

const Context = createContext<App | null>(null);

export function useApp(): App {
  const app = useContext(Context);
  if (!app) throw new Error('useApp outside AppProvider');
  return app;
}

export function AppProvider({ children, onReady }: { children: ReactNode; onReady(): void }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [saved, setSaved] = useState<{ lang: Lang; place: Place | null } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const person = useRef<string>(undefined);
  useEffect(() => api.onAuth((now) => {
    if (now?.id !== person.current) kept.clear(); // the next person on this device starts with nothing
    person.current = now?.id;
    setMe(now);
  }), []);
  useEffect(() => {
    AsyncStorage.getItem('settings')
      .then((text) => setSaved({ lang: 'en', place: null, ...(text ? JSON.parse(text) : null) }))
      .catch(() => setSaved({ lang: 'en', place: null }));
  }, []);

  const ready = me !== undefined && saved !== null;
  useEffect(() => {
    if (ready) onReady();
  }, [ready, onReady]);

  const value = useMemo<App | null>(() => {
    if (me === undefined || !saved) return null;
    const { lang, place } = saved;
    const t: T = (k, vars) => translate(lang, k, vars);
    const change = (part: Partial<typeof saved>) => {
      const next = { ...saved, ...part };
      setSaved(next);
      AsyncStorage.setItem('settings', JSON.stringify(next)).catch(() => {});
    };
    const notify = (text: string) => {
      clearTimeout(timer.current);
      setToast(text);
      timer.current = setTimeout(() => setToast(null), 4000);
    };
    return {
      api, me, lang, rtl: lang === 'ur', t, place, toast, notify,
      setLang: (l) => change({ lang: l }),
      setPlace: (p) => change({ place: p }),
      async attempt(action) {
        try {
          await action();
          return true;
        } catch (e) {
          if (__DEV__) console.warn(e);
          notify(t(errorKey(e)));
          return false;
        }
      },
      needAccount() {
        if (canEnter(me)) return true;
        router.push('/sign-in');
        return false;
      },
    };
  }, [me, saved, toast]);

  return value && <Context.Provider value={value}>{children}</Context.Provider>;
}

/** What was shown last, so that opening the same thing again is instant while the newest version loads. */
const kept = new Map<string, unknown>();
const KEPT = 40;
function keep(name: string, data: unknown) {
  kept.delete(name);
  kept.set(name, data);
  if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
}

/** Loads data whenever the screen comes into view or `deps` change. With a `name`, shows the last known data first. */
export function useLoad<R>(load: () => Promise<R>, deps: unknown[], name?: string) {
  const [state, setState] = useState<{ data?: R; failed?: boolean }>(() => ({ data: name ? kept.get(name) as R | undefined : undefined }));
  const latest = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const data = await load();
      if (turn !== latest.current) return;
      if (name) keep(name, data);
      setState({ data });
    } catch (e) {
      if (__DEV__) console.warn(e);
      if (turn === latest.current) setState((s) => ({ ...s, failed: true }));
    }
  }, deps);
  useFocusEffect(useCallback(() => void reload(), [reload]));
  return { ...state, reload };
}

const MOST = 96; // the server gives at most 100 at once
/** A long list, one page at a time: `more` adds the next page. Coming back to the screen refreshes everything that was shown. */
export function usePages<R extends { id: string }>(load: (part: Part) => Promise<R[]>, deps: unknown[]) {
  const [state, setState] = useState<{ rows?: R[]; failed?: boolean; end?: boolean; adding?: boolean; stuck?: boolean }>({});
  const turn = useRef(0);
  const got = useRef(0);
  const adding = useRef(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const get = useCallback(load, deps);
  useEffect(() => {
    got.current = 0; // another search starts at the top
  }, [get]);

  const reload = useCallback(async () => {
    const mine = ++turn.current;
    adding.current = false;
    const want = Math.max(PAGE, Math.ceil(got.current / PAGE) * PAGE);
    const parts = Array.from({ length: Math.ceil(want / MOST) }, (_, i) => ({ skip: i * MOST, take: Math.min(MOST, want - i * MOST) }));
    try {
      const found = (await Promise.all(parts.map(get))).flat();
      if (mine !== turn.current) return;
      got.current = found.length;
      setState({ rows: once(found), end: found.length < want });
    } catch (e) {
      if (__DEV__) console.warn(e);
      if (mine === turn.current) setState((s) => ({ ...s, failed: true, adding: false }));
    }
  }, [get]);
  useFocusEffect(useCallback(() => void reload(), [reload]));

  const more = async () => {
    if (!state.rows || state.end || state.failed || adding.current) return;
    const mine = turn.current;
    adding.current = true;
    setState((s) => ({ ...s, adding: true, stuck: false }));
    try {
      const found = await get({ skip: got.current, take: PAGE });
      if (mine !== turn.current) return;
      got.current += found.length;
      setState((s) => ({ ...s, rows: once([...s.rows ?? [], ...found]), end: found.length < PAGE, adding: false }));
    } catch (e) {
      if (__DEV__) console.warn(e);
      if (mine === turn.current) setState((s) => ({ ...s, adding: false, stuck: true }));
    }
    if (mine === turn.current) adding.current = false;
  };
  return { ...state, reload, more };
}
/** A new post moves the others down, so the next page can start with one that is already shown. */
const once = <R extends { id: string }>(rows: R[]) => [...new Map(rows.map((r) => [r.id, r])).values()];

export type Question = { message: string; yes: string; no: string; answer(yes: boolean): void };
let show: ((question: Question) => void) | undefined;
/** The box that shows questions on the web, see components/confirm-box. */
export function onQuestion(cb: (question: Question) => void) {
  show = cb;
  return () => void (show = undefined);
}

export function confirm(message: string, yes: string, no: string): Promise<boolean> {
  if (Platform.OS === 'web') return new Promise((answer) => (show ? show({ message, yes, no, answer }) : answer(false)));
  return new Promise((resolve) =>
    Alert.alert(message, undefined, [
      { text: no, style: 'cancel', onPress: () => resolve(false) },
      { text: yes, onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );
}
