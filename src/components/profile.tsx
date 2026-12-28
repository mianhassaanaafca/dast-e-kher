import { useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../lib/app';
import { isAdult, parseBirth } from '../lib/birth';
import type { Gender } from '../lib/types';
import { Button, C, Chip, Field, T, styles } from './ui';

/** The last step of making an account: name, male or female, and date of birth. */
export function ProfileForm() {
  const { api, me, t, attempt, notify } = useApp();
  const [name, setName] = useState(me?.name ?? '');
  const [gender, setGender] = useState<Gender | null>(null);
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');

  const save = async () => {
    if (name.trim().length < 2) return notify(t('needName'));
    if (!gender) return notify(t('needGender'));
    const born = parseBirth(day, month, year);
    if (!born) return notify(t('needBorn'));
    if (!isAdult(born)) return notify(t('e_under_18'));
    await attempt(() => api.saveProfile(name.trim(), gender, born));
  };
  const number = { keyboardType: 'number-pad', style: { textAlign: 'center' } } as const;
  return (
    <View style={{ gap: 22 }}>
      <Field label={t('name')} hint={t('nameHint')} value={name} onChangeText={setName} maxLength={40} autoComplete="name" />
      <View style={{ gap: 10 }}>
        <T bold>{t('gender')}</T>
        <View style={styles.wrap}>
          <Chip icon="male" label={t('male')} on={gender === 'male'} onPress={() => setGender('male')} />
          <Chip icon="female" label={t('female')} on={gender === 'female'} onPress={() => setGender('female')} />
        </View>
      </View>
      <View style={{ gap: 10 }}>
        <T bold>{t('bornLabel')}</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label={t('day')} placeholder="25" value={day} onChangeText={setDay} maxLength={2} {...number} /></View>
          <View style={{ flex: 1 }}><Field label={t('month')} placeholder="12" value={month} onChangeText={setMonth} maxLength={2} {...number} /></View>
          <View style={{ flex: 1.4 }}><Field label={t('year')} placeholder="1995" value={year} onChangeText={setYear} maxLength={4} {...number} /></View>
        </View>
      </View>
      <T size="small" color={C.muted}>{t('detailsPrivate')}</T>
      <Button label={t('continue')} onPress={save} />
      <Button kind="quiet" label={t('signOut')} onPress={() => attempt(() => api.signOut())} />
    </View>
  );
}
