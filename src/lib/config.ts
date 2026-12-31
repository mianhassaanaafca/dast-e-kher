import { Platform } from 'react-native';
import { desktop } from './desktop';

/** How many posts, and how many messages, to load at a time. 24 fills whole rows of 2, 3 or 4. */
export const PAGE = 24;
export const MESSAGES = 50;

export const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || 'support@example.com';

/** Which sign-in buttons to show, e.g. "google,email". Leave out any you have not set up. */
const methods = (process.env.EXPO_PUBLIC_SIGN_IN || 'google,apple,phone,email').split(',').map((m) => m.trim());
export const SIGN_IN = {
  google: methods.includes('google'),
  apple: methods.includes('apple'),
  phone: methods.includes('phone'),
  email: methods.includes('email'),
};

/** Where the app files are, e.g. https://github.com/NAME/REPO/releases/latest/download */
const downloads = process.env.EXPO_PUBLIC_DOWNLOADS_URL?.replace(/\/+$/, '');
export const DOWNLOADS = downloads ? {
  android: `${downloads}/Dast-e-kher-android.apk`,
  windows: `${downloads}/Dast-e-kher-win.exe`,
  mac: `${downloads}/Dast-e-kher-mac.dmg`,
  /** The number of the newest build, written by .github/workflows/apps.yml. The Mac app can be a build behind. */
  version: `${downloads}/${desktop?.mac ? 'version-mac' : 'version'}.txt`,
} : null;

export const inBrowser = Platform.OS === 'web' && !desktop && typeof window !== 'undefined';
/** The address to share. Always the main one, also for someone who opened an older address. */
export const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL?.replace(/\/+$/, '') || (inBrowser ? window.location.origin : undefined);
