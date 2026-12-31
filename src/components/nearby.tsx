import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../lib/app';
import { Button, C, CategoryPicker, Chip, Icon, T, styles } from './ui';
import { districtName, tehsilName } from '../lib/places';
import type { Category, Within } from '../lib/types';

const RADII = [5, 10, 25, 50];

/** The current area. Tapping it changes location. */
export function PlaceBar({ right }: { right?: ReactNode }) {
  const { t, place, api } = useApp();
  const inset = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: inset.top }}>
      {api.demo && <View style={{ backgroundColor: C.accent, padding: 6 }}><T size="small" bold center>{t('demoBanner')}</T></View>}
      <View style={[styles.row, { paddingHorizontal: 16, paddingTop: 10, justifyContent: 'space-between' }]}>
        <Pressable role="button" accessibilityLabel={`${t('location')}: ${place?.area}`} onPress={() => router.push('/location')} style={[styles.row, { gap: 6, minHeight: 44, flexShrink: 1 }]}>
          <Icon name="location" color={C.primary} />
          <T size="lead" bold lines={1} style={{ flexShrink: 1 }}>{place?.area}</T>
          <Icon name="chevron-down" size={16} color={C.muted} />
        </Pressable>
        {right}
      </View>
    </View>
  );
}

/** Starts with the person's own district, or 10 km when they have not chosen one. */
export function useFilters() {
  const { place } = useApp();
  const [category, setCategory] = useState<Category | null>(null);
  const [chosen, setWithin] = useState<Within | null>(null);
  const [km, setKm] = useState(10);
  const within: Within = chosen !== null && (typeof chosen === 'number' || chosen === 'everywhere' || place?.district) ? chosen : place?.district ? 'district' : km;
  return { category, setCategory, within, setWithin, km, setKm };
}

export function Filters({ filters, children }: { filters: ReturnType<typeof useFilters>; children?: ReactNode }) {
  const { t, lang, place } = useApp();
  const { category, setCategory, within, setWithin, km, setKm } = filters;
  const byKm = typeof within === 'number';
  const distance = () => {
    const next = byKm ? RADII[(RADII.indexOf(km) + 1) % RADII.length] : km; // the first tap switches to distance, later taps change it
    setKm(next);
    setWithin(next);
  };
  return (
    <View style={{ gap: 12 }}>
      <CategoryPicker all value={category} onChange={setCategory} />
      <View style={[styles.wrap, { paddingHorizontal: 16 }]}>
        {place?.district && place.tehsil && (
          <>
            <Chip label={t('inTehsil', { n: tehsilName(place.district, place.tehsil, lang) })} on={within === 'tehsil'} onPress={() => setWithin('tehsil')} />
            <Chip label={t('inDistrict', { n: districtName(place.district, lang) })} on={within === 'district'} onPress={() => setWithin('district')} />
          </>
        )}
        <Chip icon="navigate" label={t('within', { n: km })} on={byKm} onPress={distance} />
        <Chip icon="globe-outline" label={t('everywhere')} on={within === 'everywhere'} onPress={() => setWithin('everywhere')} />
        {children}
      </View>
    </View>
  );
}

/** For an empty list: looks everywhere instead of nearby. */
export function SeeEverywhere({ filters }: { filters: ReturnType<typeof useFilters> }) {
  const { t } = useApp();
  return filters.within === 'everywhere' ? null : <Button kind="outline" icon="globe-outline" label={t('seeEverywhere')} onPress={() => filters.setWithin('everywhere')} />;
}

/** Where a post is, for lists: its tehsil, and a rough distance when it is not in the person's own tehsil. */
export function useWhere() {
  const { t, lang, place } = useApp();
  return (post: { area: string; district: string | null; tehsil: string | null; distanceKm: number }) => {
    const name = post.district && post.tehsil ? tehsilName(post.district, post.tehsil, lang) : post.area;
    if (post.district && post.district === place?.district && post.tehsil === place.tehsil) return name;
    return `${name} · ${t('aboutKm', { n: Math.max(1, Math.round(post.distanceKm)) })}`;
  };
}
