import { router } from 'expo-router';
import { FlatList, View } from 'react-native';
import { Filters, PlaceBar, roughKm, useFilters } from '../../components/nearby';
import { Button, C, Empty, IconButton, Loading, T, styles } from '../../components/ui';
import { confirm, useApp, useLoad } from '../../lib/app';

export default function Needs() {
  const { api, t, me, place, needAccount, attempt } = useApp();
  const filters = useFilters();
  const { category, radiusKm } = filters;
  const { data, failed, reload } = useLoad(() => api.needs({ place: place!, radiusKm, category }), [place, radiusKm, category]);

  const offer = (id: string) => needAccount() && attempt(async () => {
    router.push(`/chat/${await api.offer(id)}`);
  });
  const remove = async (id: string) => {
    if (await confirm(t('deleteNeedSure'), t('remove'), t('cancel'))) await attempt(() => api.deleteNeed(id)).then(reload);
  };

  return (
    <View style={{ flex: 1 }}>
      <PlaceBar right={<Button label={t('askNeed')} onPress={() => needAccount() && router.push('/new-need')} style={{ minHeight: 44 }} />} />
      <FlatList
        data={failed ? [] : data}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ paddingBottom: 32, width: '100%', maxWidth: 760, alignSelf: 'center' }}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingVertical: 12 }}>
            <View style={{ paddingHorizontal: 16 }}>
              <T size="title" bold heading>{t('needsTitle')}</T>
              <T color={C.muted}>{t('needsHint')}</T>
            </View>
            <Filters filters={filters} />
          </View>
        }
        ListEmptyComponent={failed || !data ? <Loading failed={failed} retry={reload} /> : <Empty icon="hand-left-outline" title={t('noNeeds')} />}
        renderItem={({ item: n }) => (
          <View style={{ padding: 16, gap: 8, borderTopWidth: 1, borderTopColor: C.line }}>
            <View style={styles.row}>
              <T size="lead" bold style={{ flex: 1 }}>{n.title}</T>
              {n.userId !== me?.id && <IconButton icon="flag-outline" label={t('report')} color={C.muted} onPress={() => needAccount() && router.push(`/report?kind=need&id=${n.id}&user=${n.userId}&name=${encodeURIComponent(n.userName)}`)} />}
            </View>
            {!!n.description && <T>{n.description}</T>}
            <T size="small" color={C.muted}>{[n.userName, n.area, t('aboutKm', { n: roughKm(n.distanceKm) })].join(' · ')}</T>
            {n.userId === me?.id
              ? <Button kind="danger" label={t('remove')} onPress={() => remove(n.id)} style={{ alignSelf: 'flex-start' }} />
              : <Button kind="outline" icon="gift-outline" label={t('offer')} onPress={() => offer(n.id)} style={{ alignSelf: 'flex-start' }} />}
          </View>
        )}
      />
    </View>
  );
}
