import { router } from 'expo-router';
import { FlatList, View } from 'react-native';
import { Filters, PlaceBar, useFilters, useWhere } from '../../components/nearby';
import { DeleteButton, useDeletePost } from '../../components/delete-post';
import { ReportButton } from '../../components/report-button';
import { Button, C, Empty, Loading, T, styles } from '../../components/ui';
import { useApp, useLoad } from '../../lib/app';

export default function Needs() {
  const { api, t, me, place, needAccount, attempt } = useApp();
  const filters = useFilters();
  const where = useWhere();
  const { category, within } = filters;
  const { data, failed, reload } = useLoad(() => api.needs({ place: place!, within, category }), [place, within, category]);

  const offer = (id: string) => needAccount() && attempt(async () => {
    router.push(`/chat/${await api.offer(id)}`);
  });
  const deletePost = useDeletePost();
  const remove = async (id: string) => {
    if (await deletePost('need', id)) await reload();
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
              {n.userId === me?.id ? <DeleteButton title={n.title} onPress={() => remove(n.id)} /> : <ReportButton kind="need" id={n.id} user={n.userId} name={n.userName} />}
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
