import { router } from 'expo-router';
import { Linking, View } from 'react-native';
import { About } from '../components/about';
import { Button, C, Icon, Screen, T, styles, type IconName } from '../components/ui';
import { useApp } from '../lib/app';
import { DOWNLOADS, SITE_URL } from '../lib/config';

/** The page to share on WhatsApp: how to get the app on each kind of device. */
export default function GetTheApp() {
  const { t } = useApp();
  const share = () => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(`${t('shareText')}\n${SITE_URL}/get`)}`);
  return (
    <Screen title={t('getApp')}>
      <About />
      <Button icon="open-outline" label={t('openNow')} onPress={() => router.replace('/')} />

      <Device icon="logo-apple" title={t('onIphone')} steps={t('iphoneSteps')} />
      <Device icon="logo-android" title={t('onAndroid')} steps={t(DOWNLOADS ? 'apkSteps' : 'androidSteps')}>
        {DOWNLOADS && <Button kind="outline" icon="download-outline" label={t('downloadAndroid')} onPress={() => Linking.openURL(DOWNLOADS!.android)} />}
      </Device>
      {DOWNLOADS && (
        <>
          <Device icon="logo-windows" title={t('onWindows')} steps={t('windowsSteps')}>
            <Button kind="outline" icon="download-outline" label={t('downloadWindows')} onPress={() => Linking.openURL(DOWNLOADS!.windows)} />
          </Device>
          <Device icon="laptop-outline" title={t('onMac')} steps={t('macSteps')}>
            <Button kind="outline" icon="download-outline" label={t('downloadMac')} onPress={() => Linking.openURL(DOWNLOADS!.mac)} />
          </Device>
        </>
      )}
      {SITE_URL && <Button kind="outline" icon="logo-whatsapp" label={t('shareWhatsapp')} onPress={share} />}
      <View style={[styles.wrap, { gap: 20 }]}>
        <T size="small" bold color={C.primary} onPress={() => router.push('/terms')}>{t('terms')}</T>
        <T size="small" bold color={C.primary} onPress={() => router.push('/privacy')}>{t('privacy')}</T>
      </View>
    </Screen>
  );
}

function Device({ icon, title, steps, children }: { icon: IconName; title: string; steps: string; children?: React.ReactNode }) {
  return (
    <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 16 }}>
      <View style={styles.row}>
        <Icon name={icon} />
        <T size="lead" bold heading>{title}</T>
      </View>
      <T>{steps}</T>
      {children}
    </View>
  );
}
