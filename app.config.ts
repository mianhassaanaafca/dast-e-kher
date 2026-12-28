import type { ConfigContext, ExpoConfig } from 'expo/config';

// Without these the app runs on sample data, which must never reach a store or a public release.
export default ({ config }: ConfigContext): ExpoConfig => {
  if (['production', 'whatsapp'].includes(process.env.EAS_BUILD_PROFILE ?? '') || process.env.RELEASE === '1') {
    const missing = ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_KEY', 'EXPO_PUBLIC_SUPPORT_EMAIL'].filter((name) => !process.env[name]);
    if (missing.length) throw new Error(`Release build stopped. Set ${missing.join(', ')} first (see README).`);
  }
  // Android only installs an update whose number is higher than the last one.
  const versionCode = Number(process.env.GITHUB_RUN_NUMBER) || undefined;
  return { ...config, android: { ...config.android, ...(versionCode && { versionCode }) } } as ExpoConfig;
};
