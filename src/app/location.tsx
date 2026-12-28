import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { TehsilPicker } from '../components/place';
import { Button, C, Field, Icon, Screen, T, styles } from '../components/ui';
import { useApp } from '../lib/app';
import { findMe } from '../lib/location';
import { toPlace } from '../lib/places';
import type { Place } from '../lib/types';

export default function LocationScreen() {
  const { t, lang, setLang, place, setPlace, attempt } = useApp();
  const [draft, setDraft] = useState<Place | null>(place);
  const [located, setLocated] = useState(false);

  const save = () => {
    setPlace({ ...draft!, area: draft!.area.trim() });
    router.canGoBack() ? router.back() : router.replace('/');
  };
  const pick = (district: string, tehsil: string) => {
    const chosen = toPlace(district, tehsil, lang);
    // After "Use my location" this only corrects the tehsil; the position stays the real one.
    setDraft(located && draft ? { ...chosen, lat: draft.lat, lng: draft.lng } : chosen);
  };
  return (
    <Screen
      title={place ? t('location') : t('appName')}
      back={!!place}
      right={<Button kind="quiet" label={lang === 'en' ? 'اردو' : 'English'} onPress={() => setLang(lang === 'en' ? 'ur' : 'en')} />}
      footer={<Button label={t('done')} disabled={!draft?.district || draft.area.trim().length < 2} onPress={save} />}>
      {!place && <T size="lead" bold color={C.primary}>{t('tagline')}</T>}
      <View style={{ gap: 6 }}>
        <View style={[styles.row, { gap: 8 }]}>
          <Icon name="location" size={26} color={C.primary} />
          <T size="title" bold heading>{t('whereTitle')}</T>
        </View>
        <T color={C.muted}>{t('whereHint')}</T>
      </View>
      <Button kind="outline" icon="navigate" label={t('useLocation')} onPress={() => attempt(async () => { setDraft(await findMe(lang)); setLocated(true); })} />
      {located && <T size="small" color={C.muted}>{t('checkTehsil')}</T>}
      <TehsilPicker district={draft?.district} tehsil={draft?.tehsil} onPick={pick} />
      {draft && <Field label={t('yourArea')} hint={t('areaHint')} value={draft.area} onChangeText={(area) => setDraft({ ...draft, area })} maxLength={80} />}
    </Screen>
  );
}
