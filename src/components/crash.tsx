import type { ErrorBoundaryProps } from 'expo-router';
import { Text, View } from 'react-native';
import { useApp } from '../lib/app';
import { Button, C, Empty } from './ui';

/** Shown in place of one screen that failed. The rest of the app keeps working. */
export function ScreenCrash({ retry }: ErrorBoundaryProps) {
  const { t } = useApp();
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: C.white }}>
      <Empty icon="refresh-circle-outline" title={t('crashed')} action={<Button label={t('retry')} onPress={retry} />} />
    </View>
  );
}

/** The last resort, when even the language is not known. */
export function AppCrash({ retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, padding: 24, backgroundColor: C.white }}>
      <Text style={{ fontSize: 18, textAlign: 'center', color: C.ink }}>{'Something went wrong.\nکچھ غلط ہو گیا۔'}</Text>
      <Text role="button" onPress={retry} style={{ fontSize: 18, fontWeight: '700', padding: 12, color: C.primary }}>{'Try again  ·  دوبارہ کوشش کریں'}</Text>
    </View>
  );
}
