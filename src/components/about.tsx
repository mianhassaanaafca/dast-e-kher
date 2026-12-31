import { Image } from 'expo-image';
import { View } from 'react-native';
import { useApp } from '../lib/app';
import { C, T } from './ui';

/** What the app is, for people who have not signed in yet. */
export function About() {
  const { t } = useApp();
  return (
    <View style={{ gap: 8 }}>
      <Image source={require('../../assets/logo.png')} style={{ width: 150, height: 152, alignSelf: 'center' }} contentFit="contain" accessibilityLabel={t('appName')} />
      <T size="title" bold heading color={C.primary}>{t('tagline')}</T>
      <T>{t('about')}</T>
      <T size="small" color={C.muted}>{t('projectOf')}</T>
    </View>
  );
}
