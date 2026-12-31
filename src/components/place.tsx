import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../lib/app';
import type { Key, Lang } from '../lib/i18n';
import { PROVINCES, districtName, findDistrict, fullName, placeName, searchPlaces, tehsilName } from '../lib/places';
import type { Item, Place } from '../lib/types';
import { searchWorld, toWorldPlace, type Spot } from '../lib/world';
import { Button, C, Chip, Field, T, styles } from './ui';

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
        <T bold>{t(place?.district ? 'tehsilDistrict' : 'location')}</T>
        <T color={C.muted}>{place?.district && place.tehsil ? fullName(place.district, place.tehsil, lang) : place?.area ?? t('notAdded')}</T>
      </View>
      <T bold color={C.primary} onPress={() => router.push('/location')} style={{ paddingVertical: 10 }}>{t('change')}</T>
    </View>
  );
}

type PickerProps = { district?: string; tehsil?: string; onPick(district: string, tehsil: string): void; onPlace(place: Place): void };
/** Type a town anywhere in the world. For Pakistan there is also province, then district, then tehsil. */
export function TownPicker({ district, tehsil, onPick, onPlace }: PickerProps) {
  const { t, lang, attempt } = useApp();
  const [world, setWorld] = useState<{ q: string; spots: Spot[] }>();
  const [list, setList] = useState(false);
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
  const found = typed.trim().length > 1 ? searchPlaces(typed, 5) : null;
  const looked = world && world.q === typed.trim() ? world.spots : null;
  const look = () => attempt(async () => setWorld({ q: typed.trim(), spots: await searchWorld(typed, lang) }));
  const row = ({ pressed }: { pressed: boolean }) => [{ paddingVertical: 12, minHeight: 48, borderBottomWidth: 1, borderBottomColor: C.line }, pressed && { backgroundColor: C.surface }];

  return (
    <View style={{ gap: 18 }}>
      <Field label={t('findTehsil')} placeholder={t('findTehsilHint')} value={typed} onChangeText={setTyped} autoCorrect={false} returnKeyType="search" onSubmitEditing={() => found && look()} />
      {found ? (
        <View>
          {!looked && found.map((f) => (
            <Pressable key={`${f.district}/${f.tehsil}`} role="button" accessibilityLabel={fullName(f.district, f.tehsil, lang)} onPress={() => choose(f.district, f.tehsil)} style={row}>
              <T bold>{tehsilName(f.district, f.tehsil, lang)}</T>
              <T size="small" color={C.muted}>{t('inDistrict', { n: districtName(f.district, lang) })}</T>
            </Pressable>
          ))}
          {looked?.map((s) => (
            <Pressable key={s.name} role="button" accessibilityLabel={s.name} onPress={() => { onPlace(toWorldPlace(s, lang)); setTyped(''); }} style={row}>
              <T bold>{s.name}</T>
            </Pressable>
          ))}
          {looked?.length === 0 && <T color={C.muted}>{t('noTown')}</T>}
          {looked ? <T size="small" color={C.muted} style={{ paddingTop: 8 }}>© OpenStreetMap contributors</T>
            : <Button kind="outline" icon="globe-outline" label={t('searchWorld')} onPress={look} style={{ marginTop: 12 }} />}
        </View>
      ) : !district && !list ? (
        <Button kind="quiet" icon="list" label={t('pakistanList')} onPress={() => setList(true)} style={{ alignSelf: 'flex-start' }} />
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
