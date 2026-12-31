import * as ImagePicker from 'expo-image-picker';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { Button, CategoryPicker, Chip, Field, IconButton, Photo, Screen, T, C, styles } from '../components/ui';
import { PlaceLine } from '../components/place';
import { useApp } from '../lib/app';
import { cleanPhoto } from '../lib/media';
import { AUDIENCES, CONDITIONS, type Audience, type Category, type Condition } from '../lib/types';

const MAX_PHOTOS = 4;

export default function Give() {
  const { api, t, place, attempt, notify } = useApp();
  const [id] = useState(randomUUID); // the same for every try, so a post is never made twice
  const [photos, setPhotos] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Category | null>(null);
  const [condition, setCondition] = useState<Condition>('good');
  const [audience, setAudience] = useState<Audience>('both');
  const [typedArea, setArea] = useState<string | null>(null);
  const area = typedArea ?? place?.area ?? '';

  const add = (camera: boolean) => attempt(async () => {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('camera');
    const result = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: MAX_PHOTOS - photos.length });
    if (result.canceled) return;
    const added = await Promise.all(result.assets.map(cleanPhoto));
    setPhotos((now) => [...now, ...added].slice(0, MAX_PHOTOS));
  });

  const post = async () => {
    if (!photos.length) return notify(t('needPhoto'));
    if (title.trim().length < 3) return notify(t('needTitle'));
    if (!category) return notify(t('needCategory'));
    if (area.trim().length < 2 || !place) return notify(t('needArea'));
    await attempt(async () => {
      await api.addItem({ id, title: title.trim(), description: description.trim(), category, condition, audience, photoUris: photos, place: { ...place, area: area.trim() } });
      notify(t('posted'));
      router.replace(`/item/${id}`);
    });
  };

  return (
    <Screen title={t('giveTitle')} footer={<Button label={t('post')} onPress={post} />}>
      <View style={{ gap: 10 }}>
        <T bold>{t('photos')}</T>
        <View style={styles.wrap}>
          {photos.map((uri, i) => (
            <View key={uri}>
              <Photo uri={uri} category="other" label={`${t('photos')} ${i + 1}`} style={{ width: 104, height: 104, borderRadius: 10 }} />
              <View style={{ position: 'absolute', top: 2, end: 2, backgroundColor: C.white, borderRadius: 22 }}>
                <IconButton icon="close" label={`${t('remove')} ${i + 1}`} onPress={() => setPhotos(photos.filter((p) => p !== uri))} />
              </View>
            </View>
          ))}
        </View>
        {photos.length < MAX_PHOTOS && (
          <View style={styles.wrap}>
            {Platform.OS !== 'web' && <Button kind="outline" icon="camera" label={t('takePhoto')} onPress={() => add(true)} />}
            <Button kind="outline" icon="images" label={t('fromLibrary')} onPress={() => add(false)} />
          </View>
        )}
        <T size="small" color={C.muted}>{t('photoHint')}</T>
      </View>
      <Field label={t('title')} placeholder={t('titleHint')} value={title} onChangeText={setTitle} maxLength={80} />
      <View style={{ gap: 10 }}>
        <T bold>{t('category')}</T>
        <CategoryPicker value={category} onChange={setCategory} />
      </View>
      <View style={{ gap: 10 }}>
        <T bold>{t('condition')}</T>
        <View style={styles.wrap}>{CONDITIONS.map((c) => <Chip key={c} label={t(c)} on={c === condition} onPress={() => setCondition(c)} />)}</View>
      </View>
      <Field label={t('description')} hint={t('descriptionHint')} value={description} onChangeText={setDescription} multiline maxLength={1000} />
      <View style={{ gap: 10 }}>
        <T bold>{t('audience')}</T>
        <View style={styles.wrap}>{AUDIENCES.map((a) => <Chip key={a} label={t(`aud_${a}`)} on={a === audience} onPress={() => setAudience(a)} />)}</View>
        <T size="small" color={C.muted}>{t('audienceHint')}</T>
      </View>
      <PlaceLine />
      <Field label={t('area')} hint={t('areaPrivate')} value={area} onChangeText={setArea} maxLength={80} />
    </Screen>
  );
}
