import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { DOWNLOADS } from './config';
import { desktop } from './desktop';
import { fetchInTime } from './timeout';
import { isNewer } from './version';

/** The build number, set when GitHub builds the apps. The website has none: it is always the newest version. */
export const BUILD = Number(process.env.EXPO_PUBLIC_BUILD) || 0;

const file = !DOWNLOADS ? null
  : Platform.OS === 'android' ? DOWNLOADS.android
  : desktop ? (desktop.mac ? DOWNLOADS.mac : DOWNLOADS.windows)
  : null;
export const CAN_UPDATE = BUILD > 0 && !!file;

const HOURS = 60 * 60_000;
let available = false;
let checkedAt = 0;
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};

/** Asks which build is the newest. Resolves true when it is newer than this one. */
export async function checkForUpdate(): Promise<boolean> {
  const url = DOWNLOADS!.version;
  let text: string;
  if (desktop) text = await desktop.readVersion(url);
  else {
    const res = await fetchInTime(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('network');
    text = await res.text();
  }
  checkedAt = Date.now();
  available = isNewer(BUILD, text);
  listeners.forEach((cb) => cb());
  return available;
}

export const downloadUpdate = () => Linking.openURL(file!);

export const useUpdateAvailable = () => useSyncExternalStore(subscribe, () => available, () => false);

/** Checks when the app opens and when the person comes back to it, at most every 6 hours. Silent when offline. */
export function useUpdateChecks() {
  useEffect(() => {
    if (!CAN_UPDATE) return;
    const check = () => {
      if (Date.now() - checkedAt > 6 * HOURS) checkForUpdate().catch(() => {});
    };
    check();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => sub.remove();
  }, []);
}
