import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../lib/app';
import { C, CategoryPicker, Chip, Icon, T, styles } from './ui';
import type { Category } from '../lib/types';

export const RADII = [5, 10, 25, 50];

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

export function useFilters() {
  const [category, setCategory] = useState<Category | null>(null);
  const [radiusKm, setRadius] = useState(10);
  return { category, setCategory, radiusKm, setRadius };
}

export function Filters({ filters, children }: { filters: ReturnType<typeof useFilters>; children?: ReactNode }) {
  const { t } = useApp();
  const { category, setCategory, radiusKm, setRadius } = filters;
  return (
    <View style={{ gap: 12 }}>
      <CategoryPicker all value={category} onChange={setCategory} />
      <View style={[styles.wrap, { paddingHorizontal: 16 }]}>
        <Chip icon="navigate" label={t('within', { n: radiusKm })} on={false} onPress={() => setRadius(RADII[(RADII.indexOf(radiusKm) + 1) % RADII.length])} />
        {children}
      </View>
    </View>
  );
}

export const roughKm = (km: number) => Math.max(1, Math.round(km));
