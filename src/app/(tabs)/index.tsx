import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, TextInput, View, useWindowDimensions } from 'react-native';
import { Filters, PlaceBar, SeeEverywhere, useFilters, useWhere } from '../../components/nearby';
import { Skeleton } from '../../components/skeleton';
import { Button, C, Chip, Empty, Icon, Loading, MoreRows, Photo, STATUS_TONE, T, Tag, styles } from '../../components/ui';
import { UpdateNotice } from '../../components/update';
import { useApp, usePages } from '../../lib/app';

export default function Home() {
  const { api, t, place, rtl, needAccount } = useApp();
  const filters = useFilters();
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [byDistance, setByDistance] = useState(false);
  const { width } = useWindowDimensions();
  const columns = width >= 1200 ? 4 : width >= 700 ? 3 : 2;

  useEffect(() => {
    const id = setTimeout(() => setQ(typed), 350); // wait for a pause in typing
    return () => clearTimeout(id);
  }, [typed]);

  const where = useWhere();
  const { category, within } = filters;
  const { rows, failed, reload, adding, stuck, more } = usePages(
    (part) => api.items({ place: place!, within, category, q, byDistance, ...part }),
    [place, within, category, q, byDistance],
  );
  const give = () => needAccount() && router.push('/give');

  return (
    <View style={{ flex: 1 }}>
      <PlaceBar right={<Button kind="give" label={t('give')} icon="gift" onPress={give} style={{ minHeight: 44 }} />} />
      <FlatList
        key={columns}
        data={failed ? [] : rows}
        numColumns={columns}
        keyExtractor={(i) => i.id}
        columnWrapperStyle={{ gap: 12, paddingHorizontal: 16 }}
        contentContainerStyle={{ gap: 18, paddingBottom: 32, width: '100%', maxWidth: 1200, alignSelf: 'center' }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={false} onRefresh={reload} tintColor={C.primary} />}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingTop: 8 }}>
            <UpdateNotice style={{ marginHorizontal: 16 }} />
            <Button kind="outline" icon="hand-left-outline" label={t('needSomething')} onPress={() => needAccount() && router.push('/new-need')} style={{ marginHorizontal: 16 }} />
            <View style={{ marginHorizontal: 16, justifyContent: 'center' }}>
              <TextInput
                value={typed}
                onChangeText={setTyped}
                placeholder={t('search')}
                accessibilityLabel={t('search')}
                placeholderTextColor={C.hint}
                returnKeyType="search"
                style={[styles.input, { backgroundColor: C.surface, borderColor: C.line, paddingStart: 44, textAlign: rtl ? 'right' : 'left' }]}
              />
              <View style={{ position: 'absolute', start: 14, pointerEvents: 'none' }}><Icon name="search" size={20} color={C.muted} /></View>
            </View>
            <Filters filters={filters}>
              <Chip icon="swap-vertical" label={t(byDistance ? 'nearest' : 'newest')} on={false} onPress={() => setByDistance(!byDistance)} />
            </Filters>
          </View>
        }
        onEndReached={more}
        onEndReachedThreshold={0.8}
        ListFooterComponent={failed ? undefined : <MoreRows adding={adding} stuck={stuck} more={more} />}
        ListEmptyComponent={
          failed ? <Loading failed retry={reload} /> : !rows ? <Skeleton kind="grid" columns={columns} /> : (
            <Empty icon="gift-outline" title={t('noItems')} hint={t('noItemsHint')} action={<View style={{ gap: 12 }}><SeeEverywhere filters={filters} /><Button kind="give" label={t('giveTitle')} onPress={give} /></View>} />
          )
        }
        renderItem={({ item }) => (
          <Pressable role="link" accessibilityLabel={item.title} onPress={() => router.push(`/item/${item.id}`)} style={({ pressed }) => ({ flex: 1, maxWidth: `${100 / columns}%`, gap: 6, opacity: pressed ? 0.8 : 1 })}>
            <Photo uri={item.photos[0]} category={item.category} label={item.title} style={{ width: '100%', aspectRatio: 1, borderRadius: 12 }} />
            {item.status === 'reserved' && <Tag tone={STATUS_TONE.reserved} label={t('reserved')} />}
            <T bold lines={2}>{item.title}</T>
            <T size="small" color={C.muted} lines={1}>{where(item)}</T>
          </Pressable>
        )}
      />
    </View>
  );
}
