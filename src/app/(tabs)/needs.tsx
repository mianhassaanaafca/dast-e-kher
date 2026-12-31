import { router } from 'expo-router';
import { FlatList, View } from 'react-native';
import { Filters, PlaceBar, SeeEverywhere, useFilters, useWhere } from '../../components/nearby';
import { DeleteButton, useDeletePost } from '../../components/delete-post';
import { ReportButton } from '../../components/report-button';
import { Skeleton } from '../../components/skeleton';
import { Button, C, Empty, Loading, MoreRows, T, styles } from '../../components/ui';
import { useApp, usePages } from '../../lib/app';

export default function Needs() {
  const { api, t, me, place, needAccount, attempt } = useApp();
  const filters = useFilters();
  const where = useWhere();
  const { category, within } = filters;
  const { rows, failed, reload, adding, stuck, more } = usePages((part) => api.needs({ place: place!, within, category, ...part }), [place, within, category]);
  const ask = () => needAccount() && router.push('/new-need');

  const offer = (id: string) => needAccount() && attempt(async () => {
    router.push(`/chat/${await api.offer(id)}`);
  });
  const deletePost = useDeletePost();
  const remove = async (id: string, mine: boolean) => {
    if (await deletePost('need', id, !mine)) await reload();
  };

  return (
    <View style={{ flex: 1 }}>
      <PlaceBar right={<Button label={t('askNeed')} onPress={ask} style={{ minHeight: 44 }} />} />
      <FlatList
        data={failed ? [] : rows}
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
        onEndReached={more}
        onEndReachedThreshold={0.8}
        ListFooterComponent={failed ? undefined : <MoreRows adding={adding} stuck={stuck} more={more} />}
        ListEmptyComponent={failed ? <Loading failed retry={reload} /> : !rows ? <Skeleton kind="rows" />
          : <Empty icon="hand-left-outline" title={t('noNeeds')} hint={t('noNeedsHint')} action={<View style={{ gap: 12 }}><SeeEverywhere filters={filters} /><Button label={t('askNeed')} onPress={ask} /></View>} />}
        renderItem={({ item: n }) => (
          <View style={{ padding: 16, gap: 8, borderTopWidth: 1, borderTopColor: C.line }}>
            <View style={styles.row}>
              <T size="lead" bold style={{ flex: 1 }}>{n.title}</T>
              {n.userId === me?.id || me?.admin ? <DeleteButton title={n.title} onPress={() => remove(n.id, n.userId === me?.id)} /> : <ReportButton kind="need" id={n.id} user={n.userId} name={n.userName} />}
            </View>
            {!!n.description && <T>{n.description}</T>}
            <T size="small" color={C.muted}>{[n.userName, where(n)].join(' · ')}</T>
            {n.userId !== me?.id && <Button kind="outline" icon="chatbubbles-outline" label={t('offer')} onPress={() => offer(n.id)} style={{ alignSelf: 'flex-start' }} />}
          </View>
        )}
      />
    </View>
  );
}
