import { View, type ViewStyle } from 'react-native';
import { useApp } from '../lib/app';
import { desktop } from '../lib/desktop';
import { downloadUpdate, useUpdateAvailable } from '../lib/update';
import { Button, C, T } from './ui';

/** Shown only in an installed app that is older than the newest one. */
export function UpdateNotice({ style }: { style?: ViewStyle }) {
  const { t, attempt } = useApp();
  if (!useUpdateAvailable()) return null;
  return (
    <View style={[{ padding: 16, gap: 10, borderRadius: 14, backgroundColor: C.primarySoft }, style]}>
      <T size="lead" bold>{t('updateTitle')}</T>
      <T>{t(!desktop ? 'updateAndroid' : desktop.mac ? 'updateMac' : 'updateWindows')}</T>
      <Button icon="download-outline" label={t('updateNow')} onPress={() => attempt(downloadUpdate)} />
    </View>
  );
}
