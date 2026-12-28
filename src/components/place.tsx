import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../lib/app';
import type { Key, Lang } from '../lib/i18n';
import { PROVINCES, districtName, findDistrict, fullName, placeName, searchPlaces, tehsilName } from '../lib/places';
import type { Item } from '../lib/types';
import { C, Chip, Field, T, styles } from './ui';

/** The area as it was typed, followed by the tehsil and district when the typed text is something else. */
export function whereLine(item: Pick<Item, 'area' | 'district' | 'tehsil'>, lang: Lang): string {
  const { area, district, tehsil } = item;
  if (!district || !tehsil) return area;
  const same = area === fullName(district, tehsil, 'en') || area === fullName(district, tehsil, 'ur');
  return same ? fullName(district, tehsil, lang) : `${area} · ${fullName(district, tehsil, lang)}`;
}

/** The chosen tehsil and district in a form, with a way to change them. */
export function PlaceLine() {
  const { t, lang, place } = useApp();
  return (
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      <View style={{ flex: 1 }}>
        <T bold>{t('tehsilDistrict')}</T>
        <T color={C.muted}>{place?.district && place.tehsil ? fullName(place.district, place.tehsil, lang) : t('notAdded')}</T>
      </View>
      <T bold color={C.primary} onPress={() => router.push('/location')} style={{ paddingVertical: 10 }}>{t('change')}</T>
    </View>
  );
}

/** Province, then district, then tehsil; or type a name. */
export function TehsilPicker({ district, tehsil, onPick }: { district?: string; tehsil?: string; onPick(district: string, tehsil: string): void }) {
  const { t, lang } = useApp();
  const [typed, setTyped] = useState('');
  // null: being chosen now. undefined: follow the value from outside.
  const [prov, setProv] = useState<string | null>();
  const [dist, setDist] = useState<string | null>();
  const provNow = prov === undefined ? findDistrict(district)?.province.en ?? null : prov;
  const distNow = dist === undefined ? district ?? null : dist;
  const districts = PROVINCES.find((p) => p.en === provNow)?.districts ?? [];

  const choose = (d: string, name: string) => {
    onPick(d, name);
    setTyped('');
    setProv(undefined);
    setDist(undefined);
  };
  const openDistrict = (d: string) => {
    const only = findDistrict(d)!.tehsils;
    if (only.length === 1) choose(d, only[0][0]);
    else setDist(d);
  };
  const openProvince = (p: string) => {
    setProv(p);
    setDist(null);
    const only = PROVINCES.find((x) => x.en === p)!.districts;
    if (only.length === 1) openDistrict(only[0].en);
  };
  const found = typed.trim().length > 1 ? searchPlaces(typed) : null;

  return (
    <View style={{ gap: 18 }}>
      <Field label={t('findTehsil')} placeholder={t('findTehsilHint')} value={typed} onChangeText={setTyped} autoCorrect={false} />
      {found ? (
        <View>
          {found.length === 0 && <T color={C.muted}>{t('noTehsil')}</T>}
          {found.map((f) => (
            <Pressable key={`${f.district}/${f.tehsil}`} role="button" accessibilityLabel={fullName(f.district, f.tehsil, lang)} onPress={() => choose(f.district, f.tehsil)} style={({ pressed }) => [{ paddingVertical: 12, minHeight: 48, borderBottomWidth: 1, borderBottomColor: C.line }, pressed && { backgroundColor: C.surface }]}>
              <T bold>{tehsilName(f.district, f.tehsil, lang)}</T>
              <T size="small" color={C.muted}>{t('inDistrict', { n: districtName(f.district, lang) })}</T>
            </Pressable>
          ))}
        </View>
      ) : (
        <>
          <Level label="province" options={PROVINCES.map((p) => ({ id: p.en, name: placeName(p, lang) }))} value={provNow} onChange={openProvince} onClear={() => { setProv(null); setDist(null); }} />
          {provNow && <Level label="district" options={districts.map((d) => ({ id: d.en, name: placeName(d, lang) }))} value={distNow} onChange={openDistrict} onClear={() => setDist(null)} />}
          {provNow && distNow && <Level label="tehsil" options={findDistrict(distNow)!.tehsils.map(([en]) => ({ id: en, name: tehsilName(distNow, en, lang) }))} value={distNow === district ? tehsil ?? null : null} keepOpen onChange={(x) => choose(distNow, x)} />}
        </>
      )}
    </View>
  );
}

type LevelProps = { label: Key; options: { id: string; name: string }[]; value: string | null; keepOpen?: boolean; onChange(id: string): void; onClear?(): void };
/** One row of choices. Once something is chosen only that stays, and tapping it opens the choices again. */
function Level({ label, options, value, keepOpen, onChange, onClear }: LevelProps) {
  const { t } = useApp();
  const closed = value !== null && !keepOpen;
  return (
    <View style={{ gap: 8 }}>
      <T bold>{t(label)}</T>
      <View style={[styles.wrap, { alignItems: 'center' }]}>
        {options.filter((o) => !closed || o.id === value).map((o) => (
          <Chip key={o.id} label={o.name} icon={closed ? 'chevron-down' : undefined} on={o.id === value} onPress={() => (closed ? onClear?.() : onChange(o.id))} />
        ))}
      </View>
    </View>
  );
}
