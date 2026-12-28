import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, C, Chip, Field, Icon, Screen, T, styles } from '../components/ui';
import { useApp } from '../lib/app';
import { CITIES, findMe } from '../lib/location';
import type { Place } from '../lib/types';

export default function LocationScreen() {
  const { t, lang, setLang, place, setPlace, attempt } = useApp();
  const [draft, setDraft] = useState<Place | null>(place);

  const save = () => {
    setPlace({ ...draft!, area: draft!.area.trim() });
    router.canGoBack() ? router.back() : router.replace('/');
  };
  return (
    <Screen
      title={place ? t('location') : t('appName')}
      back={!!place}
      right={<Button kind="quiet" label={lang === 'en' ? 'اردو' : 'English'} onPress={() => setLang(lang === 'en' ? 'ur' : 'en')} />}
      footer={<Button label={t('done')} disabled={!draft || draft.area.trim().length < 2} onPress={save} />}>
      {!place && <T size="lead" bold color={C.primary}>{t('tagline')}</T>}
      <View style={{ gap: 6 }}>
        <View style={[styles.row, { gap: 8 }]}>
          <Icon name="location" size={26} color={C.primary} />
          <T size="title" bold heading>{t('whereTitle')}</T>
        </View>
        <T color={C.muted}>{t('whereHint')}</T>
      </View>
      <Button kind="outline" icon="navigate" label={t('useLocation')} onPress={() => attempt(async () => setDraft(await findMe()))} />
      <View style={{ gap: 10 }}>
        <T bold>{t('orCity')}</T>
        <View style={styles.wrap}>
          {CITIES.map((c) => (
            <Chip key={c.en} label={c[lang]} on={draft?.lat === c.lat && draft.lng === c.lng} onPress={() => setDraft({ area: c[lang], lat: c.lat, lng: c.lng })} />
          ))}
        </View>
      </View>
      {draft && <Field label={t('yourArea')} hint={t('areaHint')} value={draft.area} onChangeText={(area) => setDraft({ ...draft, area })} maxLength={80} />}
    </Screen>
  );
}
