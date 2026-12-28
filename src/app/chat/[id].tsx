import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { Composer } from '../../components/composer';
import { Decision } from '../../components/decision';
import { Bubble } from '../../components/message';
import { C, Empty, IconButton, Loading, Notice, Screen, T } from '../../components/ui';
import { useApp, useLoad } from '../../lib/app';
import type { Message } from '../../lib/types';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, me, t } = useApp();
  const [messages, setMessages] = useState<Message[]>([]);
  const add = (m: Message) => setMessages((now) => (now.some((x) => x.id === m.id) ? now : [...now, m]));

  const { data, failed, reload } = useLoad(async () => {
    if (!me) return {};
    const [chats, history] = await Promise.all([api.chats(), api.messages(id)]);
    setMessages(history);
    await api.markRead(id);
    const chat = chats.find((c) => c.id === id);
    const item = chat?.itemId ? await api.item(chat.itemId) : null;
    const ask = !item ? null
      : item.owner === me.id ? (await api.asksFor(item.id)).find((a) => a.userId === chat?.otherId)
      : await api.myAskFor(item.id);
    return { chat, item, ask };
  }, [id, me?.id]);

  useEffect(() => {
    if (!me) return;
    return api.onMessage(id, (m) => {
      add(m);
      api.markRead(id).catch(() => {});
    });
  }, [id, me?.id]);

  if (!data) return <Screen title=""><Loading failed={failed} retry={reload} /></Screen>;
  const { chat, item, ask } = data;
  if (!chat) return <Screen title=""><Empty icon="chatbubbles-outline" title={t('e_not_allowed')} /></Screen>;

  return (
    <Screen
      title={chat.otherName}
      scroll={false}
      right={<IconButton icon="flag-outline" label={t('report')} onPress={() => router.push(`/report?kind=user&id=${chat.otherId}&user=${chat.otherId}&name=${encodeURIComponent(chat.otherName)}`)} />}
      footer={<Composer chatId={id} otherName={chat.otherName} onSent={add} />}>
      {item && ask && <Decision item={item} ask={ask} talking={messages.length > 0} reload={reload} />}
      <FlatList
        inverted={messages.length > 0}
        data={[...messages].reverse()}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        ListFooterComponent={
          <View style={{ gap: 12, marginBottom: 12 }}>
            <T bold center color={C.primary} onPress={chat.itemId ? () => router.push(`/item/${chat.itemId}`) : undefined}>{chat.title}</T>
            <Notice icon="shield-checkmark">{t('safety')}</Notice>
            {messages.length === 0 && <T center color={C.muted}>{t('newChat')}</T>}
          </View>
        }
        renderItem={({ item: m }) => <Bubble message={m} mine={m.sender === me?.id} />}
      />
    </Screen>
  );
}
