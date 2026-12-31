import { router } from 'expo-router';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from '../../components/skeleton';
import { Avatar, Button, C, Empty, Loading, T, styles } from '../../components/ui';
import { useApp, useLoad } from '../../lib/app';

const LAST = { photo: 'photo', video: 'video', voice: 'voice', location: 'place' } as const;

export default function Chats() {
  const { api, t, me } = useApp();
  const inset = useSafeAreaInsets();
  const { data, failed, reload } = useLoad(() => (me ? api.chats() : Promise.resolve([])), [me?.id]);
  return (
    <View style={{ flex: 1, paddingTop: inset.top + 16 }}>
      <FlatList
        data={failed ? [] : data}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.column}
        ListHeaderComponent={<T size="title" bold heading style={{ paddingHorizontal: 16, paddingBottom: 12 }}>{t('chats')}</T>}
        ListEmptyComponent={
          !me ? <Empty icon="chatbubbles-outline" title={t('signInNeeded')} hint={t('noChatsHint')} action={<Button label={t('signIn')} onPress={() => router.push('/sign-in')} />} />
            : failed ? <Loading failed retry={reload} />
            : !data ? <Skeleton kind="rows" />
              : <Empty icon="chatbubbles-outline" title={t('noChats')} hint={t('noChatsHint')} action={<Button label={t('seeItems')} onPress={() => router.navigate('/')} />} />
        }
        renderItem={({ item: c }) => (
          <Pressable role="link" accessibilityLabel={`${c.otherName}, ${c.title}`} onPress={() => router.push(`/chat/${c.id}`)} style={({ pressed }) => [styles.row, { padding: 16, borderTopWidth: 1, borderTopColor: C.line }, pressed && { backgroundColor: C.surface }]}>
            <Avatar name={c.otherName} />
            <View style={{ flex: 1 }}>
              <T bold lines={1}>{c.otherName}</T>
              <T size="small" color={C.primary} lines={1}>{c.title}</T>
              <T color={c.unread ? C.ink : C.muted} bold={c.unread} lines={1}>{!c.lastKind ? t('newChat') : c.lastKind === 'text' ? c.lastBody : t(LAST[c.lastKind])}</T>
            </View>
            {c.unread && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.primary }} />}
          </Pressable>
        )}
      />
    </View>
  );
}
