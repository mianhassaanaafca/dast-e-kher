import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { MapPicker } from '../components/map';
import { TownPicker } from '../components/place';
import { Button, C, Field, Icon, Screen, T, styles } from '../components/ui';
import { useApp } from '../lib/app';
import { inBrowser } from '../lib/config';
import { errorKey, type Key } from '../lib/i18n';
import { findMe } from '../lib/location';
import { fullName, toPlace } from '../lib/places';
import type { Place } from '../lib/types';

export default function LocationScreen() {
  const { t, lang, setLang, place, setPlace } = useApp();
  const [draft, setDraft] = useState<Place | null>(place);
  const [located, setLocated] = useState(0); // how many times a position was found or chosen on the map
  const [mapOpen, setMapOpen] = useState(false);
  const [byMap, setByMap] = useState(false); // chosen on the map, not found
  const [search, setSearch] = useState<Key | 'busy' | null>(null); // looking, or what went wrong

  const find = async () => {
    setSearch('busy');
    setByMap(false);
    try {
      setDraft(await findMe(lang));
      setLocated((n) => n + 1);
      setSearch(null);
    } catch (e) {
      if (__DEV__) console.warn(e);
      setSearch(errorKey(e));
    }
  };
  const pickTown = (chosen: Place) => {
    setDraft(chosen);
    setLocated(0); // a tehsil chosen after this brings its own position
    setSearch(null);
  };
  const pickOnMap = (chosen: Place) => {
    setDraft(chosen);
    setLocated((n) => n + 1);
    setSearch(null);
    setByMap(true);
    setMapOpen(false);
  };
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
      footer={<Button label={t('done')} disabled={!draft || draft.area.trim().length < 2} onPress={save} />}>
      {!place && <T size="lead" bold color={C.primary}>{t('tagline')}</T>}
      <View style={{ gap: 6 }}>
        <View style={[styles.row, { gap: 8 }]}>
          <Icon name="location" size={26} color={C.primary} />
          <T size="title" bold heading>{t('whereTitle')}</T>
        </View>
        <T color={C.muted}>{t('whereHint')}</T>
      </View>
      <Button kind="outline" icon="navigate" label={t('useLocation')} onPress={find} />
      <Button kind="outline" icon="map" label={t('chooseOnMap')} disabled={search === 'busy'} onPress={() => setMapOpen(true)} />
      {mapOpen && <MapPicker start={draft} onPick={pickOnMap} onClose={() => setMapOpen(false)} />}
      {search === 'busy' ? (
        <T color={C.muted} center>{t('finding')}</T>
      ) : search ? (
        <View role="alert" style={{ gap: 6, padding: 14, borderRadius: 12, backgroundColor: C.surface }}>
          <T bold>{t(search)}</T>
          {search === 'e_location_denied' && <T color={C.muted}>{t(Platform.OS !== 'web' ? 'allowOnPhone' : inBrowser ? 'allowInBrowser' : 'allowOnComputer')}</T>}
          {search === 'e_location_denied' && Platform.OS !== 'web' && <Button kind="outline" icon="settings" label={t('openSettings')} onPress={() => Linking.openSettings()} />}
        </View>
      ) : located > 0 && draft?.area ? (
        <View role="status" style={{ gap: 2, padding: 14, borderRadius: 12, backgroundColor: C.surface }}>
          <View style={[styles.row, { gap: 8 }]}>
            <Icon name="checkmark-circle" color={C.primary} />
            <T bold style={{ flexShrink: 1 }}>{t(byMap ? 'placeChosen' : 'foundYou', { n: draft.district && draft.tehsil ? fullName(draft.district, draft.tehsil, lang) : draft.area })}</T>
          </View>
          {!!draft.district && <T size="small" color={C.muted}>{t('checkTehsil')}</T>}
        </View>
      ) : null}
      {/* A new key closes any list that was open, so it shows the tehsil that was found. */}
      <TownPicker key={`${located} ${draft?.district ?? ''}`} district={draft?.district} tehsil={draft?.tehsil} onPick={pick} onPlace={pickTown} />
      {draft && <Field label={t('yourArea')} hint={t('areaHint')} value={draft.area} onChangeText={(area) => setDraft({ ...draft, area })} maxLength={80} />}
    </Screen>
  );
}
