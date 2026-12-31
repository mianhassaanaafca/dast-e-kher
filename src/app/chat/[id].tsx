import { randomUUID } from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, View } from 'react-native';
import { Composer } from '../../components/composer';
import { Decision } from '../../components/decision';
import { Bubble } from '../../components/message';
import { ReportButton } from '../../components/report-button';
import { Skeleton } from '../../components/skeleton';
import { C, Empty, Loading, MoreRows, Notice, Screen, T } from '../../components/ui';
import { useApp, useLoad } from '../../lib/app';
import { MESSAGES } from '../../lib/config';
import { errorKey } from '../../lib/i18n';
import type { Message } from '../../lib/types';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, me, t, notify } = useApp();
  const [messages, setMessages] = useState<Message[]>([]);
  const [older, setOlder] = useState<{ end?: boolean; adding?: boolean; stuck?: boolean }>({});
  const loadingOlder = useRef(false);
  /** Adds a message, or replaces the copy that was still being sent. */
  const put = (m: Message) => setMessages((now) => (now.some((x) => x.id === m.id) ? now.map((x) => (x.id === m.id ? m : x)) : [...now, m]));
  const drop = (gone: string) => setMessages((now) => now.filter((x) => x.id !== gone));

  /** Shows the text at once and sends it behind the scenes. Resolves false when the server refuses the words. */
  const sendText = async (m: Message) => {
    put({ ...m, state: 'sending' });
    try {
      put(await api.send(id, m.body, m.id));
      return true;
    } catch (e) {
      const why = errorKey(e);
      notify(t(why));
      if (why === 'e_generic' || why === 'e_timeout') {
        put({ ...m, state: 'failed' }); // most likely the connection: it stays here to try again
        return true;
      }
      drop(m.id);
      return false;
    }
  };
  const write = (body: string) => sendText({ id: randomUUID(), chatId: id, sender: me!.id, kind: 'text', body, file: null, seconds: null, lat: null, lng: null, createdAt: new Date().toISOString() });

  const { data, failed, reload } = useLoad(async () => {
    if (!me) return {};
    const [chats, history] = await Promise.all([api.chats(), api.messages(id)]);
    // Keep older pages, and texts that are not sent yet.
    setMessages((now) => {
      const known = new Set(history.map((m) => m.id));
      const joined = history.length === MESSAGES && now.some((m) => m.id === history[0].id); // else there is a gap: load those again
      const before = joined ? now.filter((m) => !m.state && m.createdAt < history[0].createdAt) : [];
      return [...before, ...history, ...now.filter((m) => m.state && !known.has(m.id))];
    });
    setOlder({ end: history.length < MESSAGES });
    await api.markRead(id);
    const chat = chats.find((c) => c.id === id);
    const item = chat?.itemId ? await api.item(chat.itemId) : null;
    const ask = !item ? null
      : item.owner === me.id ? (await api.asksFor(item.id)).find((a) => a.userId === chat?.otherId)
      : await api.myAskFor(item.id);
    return { chat, item, ask };
  }, [id, me?.id]);

  const loadOlder = async () => {
    const first = messages.find((m) => !m.state);
    if (!data || !first || older.end || loadingOlder.current) return;
    loadingOlder.current = true;
    setOlder({ adding: true });
    try {
      const found = await api.messages(id, first.createdAt);
      setMessages((now) => [...found.filter((m) => !now.some((x) => x.id === m.id)), ...now]);
      setOlder({ end: found.length < MESSAGES });
    } catch {
      setOlder({ stuck: true });
    }
    loadingOlder.current = false;
  };

  useEffect(() => {
    if (!me) return;
    return api.onMessage(id, (m) => {
      put(m);
      api.markRead(id).catch(() => {});
    });
  }, [id, me?.id]);

  if (!data) return <Screen title="">{failed ? <Loading failed retry={reload} /> : <Skeleton kind="chat" />}</Screen>;
  const { chat, item, ask } = data;
  if (!chat) return <Screen title=""><Empty icon="chatbubbles-outline" title={t('e_not_allowed')} /></Screen>;

  return (
    <Screen
      title={chat.otherName}
      scroll={false}
      right={<ReportButton kind="user" id={chat.otherId} user={chat.otherId} name={chat.otherName} />}
      footer={<Composer chatId={id} otherName={chat.otherName} onText={write} onSent={put} />}>
      {item && ask && <Decision item={item} ask={ask} talking={messages.length > 0} reload={reload} />}
      <FlatList
        inverted={messages.length > 0}
        data={[...messages].reverse()}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        onEndReached={loadOlder}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          <View style={{ gap: 12, marginBottom: 12 }}>
            <MoreRows adding={older.adding} stuck={older.stuck} more={loadOlder} />
            <T bold center color={C.primary} onPress={chat.itemId ? () => router.push(`/item/${chat.itemId}`) : undefined}>{chat.title}</T>
            <Notice icon="shield-checkmark">{t('safety')}</Notice>
            {messages.length === 0 && <T center color={C.muted}>{t('newChat')}</T>}
          </View>
        }
        renderItem={({ item: m }) => <Bubble message={m} mine={m.sender === me?.id} onRetry={sendText} />}
      />
    </Screen>
  );
}
