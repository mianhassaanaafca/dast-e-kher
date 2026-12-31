import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, CategoryPicker, Field, Screen, T } from '../components/ui';
import { PlaceLine } from '../components/place';
import { useApp } from '../lib/app';
import type { Category } from '../lib/types';

export default function NewNeed() {
  const { api, t, place, attempt, notify } = useApp();
  const [id] = useState(randomUUID); // the same for every try, so a request is never posted twice
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Category | null>(null);
  const [typedArea, setArea] = useState<string | null>(null);
  const area = typedArea ?? place?.area ?? '';

  const post = async () => {
    if (title.trim().length < 3) return notify(t('needTitle'));
    if (!category) return notify(t('needCategory'));
    if (area.trim().length < 2 || !place) return notify(t('needArea'));
    await attempt(async () => {
      await api.addNeed({ id, title: title.trim(), description: description.trim(), category, place: { ...place, area: area.trim() } });
      notify(t('needPosted'));
      router.replace('/needs');
    });
  };
  return (
    <Screen title={t('askNeed')} footer={<Button label={t('postNeed')} onPress={post} />}>
      <Field label={t('needTitleLabel')} value={title} onChangeText={setTitle} maxLength={80} autoFocus />
      <View style={{ gap: 10 }}>
        <T bold>{t('category')}</T>
        <CategoryPicker value={category} onChange={setCategory} />
      </View>
      <Field label={t('description')} value={description} onChangeText={setDescription} multiline maxLength={1000} />
      <PlaceLine />
      <Field label={t('yourArea')} hint={t('areaPrivate')} value={area} onChangeText={setArea} maxLength={80} />
    </Screen>
  );
}
