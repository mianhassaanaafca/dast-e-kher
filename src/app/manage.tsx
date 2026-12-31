import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { DeleteButton, useDeletePost } from '../components/delete-post';
import { Skeleton } from '../components/skeleton';
import { C, Empty, Field, Loading, MoreRows, Photo, STATUS_TONE, Screen, T, Tag, styles } from '../components/ui';
import { useApp, usePages } from '../lib/app';
import { fullDate } from './(tabs)/account';

/** The master account's page: every post everywhere, with a delete button. The server refuses everyone else. */
export default function Manage() {
  const { me } = useApp();
  return me?.admin ? <AllPosts /> : <Redirect href="/" />;
}

function AllPosts() {
  const { api, t, lang } = useApp();
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQ(typed), 350); // wait for a pause in typing
    return () => clearTimeout(id);
  }, [typed]);
  const { rows, failed, reload, adding, stuck, more } = usePages((part) => api.allPosts({ q, ...part }), [q]);
  const deletePost = useDeletePost();

  return (
    <Screen title={t('allPosts')} scroll={false}>
      <View style={{ padding: 16 }}>
        <Field label={t('searchPosts')} value={typed} onChangeText={setTyped} autoCorrect={false} returnKeyType="search" />
      </View>
      <FlatList
        data={failed ? [] : rows}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        onEndReached={more}
        onEndReachedThreshold={0.8}
        ListFooterComponent={failed ? undefined : <MoreRows adding={adding} stuck={stuck} more={more} />}
        ListEmptyComponent={failed ? <Loading failed retry={reload} /> : !rows ? <Skeleton kind="rows" /> : <Empty icon="file-tray-outline" title={t('noPosts')} />}
        renderItem={({ item: p }) => (
          <View style={[styles.row, { padding: 16, alignItems: 'flex-start', borderTopWidth: 1, borderTopColor: C.line }]}>
            <Photo uri={p.photos[0]} category={p.category} label={p.title} iconSize={30} style={{ width: 84, height: 84, borderRadius: 10 }} />
            <View style={{ flex: 1, gap: 4 }}>
              <T bold>{p.title}</T>
              <View style={styles.wrap}>
                {p.kind === 'need' && <Tag label={t('needTag')} />}
                {p.status !== 'open' && <Tag label={t(p.status === 'hidden' ? 'hiddenTag' : p.status)} tone={STATUS_TONE[p.status]} />}
                {p.reports > 0 && <Tag icon="flag" label={t('reportsN', { n: p.reports })} tone="warn" />}
              </View>
              {!!p.description && <T size="small" lines={3}>{p.description}</T>}
              <T size="small" color={C.muted}>{t('byName', { n: p.ownerName })}</T>
              <T size="small" color={C.muted}>{[p.area, fullDate(p.createdAt, lang)].join(' · ')}</T>
            </View>
            <DeleteButton title={p.title} onPress={async () => { if (await deletePost(p.kind, p.id, true)) await reload(); }} />
          </View>
        )}
      />
    </Screen>
  );
}
