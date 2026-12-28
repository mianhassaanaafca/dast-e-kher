import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, TextInput, View } from 'react-native';
import { Button, C, Empty, IconButton, Loading, Notice, Screen, T, styles } from '../../components/ui';
import { useApp, useLoad } from '../../lib/app';
import type { Message } from '../../lib/types';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, me, t, rtl, attempt } = useApp();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const add = (m: Message) => setMessages((now) => (now.some((x) => x.id === m.id) ? now : [...now, m]));

  const { data, failed, reload } = useLoad(async () => {
    if (!me) return { chat: undefined };
    const [chats, history] = await Promise.all([api.chats(), api.messages(id)]);
    setMessages(history);
    await api.markRead(id);
    return { chat: chats.find((c) => c.id === id) };
  }, [id, me?.id]);

  useEffect(() => {
    if (!me) return;
    return api.onMessage(id, (m) => {
      add(m);
      api.markRead(id).catch(() => {});
    });
  }, [id, me?.id]);

  if (!data) return <Screen title=""><Loading failed={failed} retry={reload} /></Screen>;
  const { chat } = data;
  if (!chat) return <Screen title=""><Empty icon="chatbubbles-outline" title={t('e_not_allowed')} /></Screen>;

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    if (!(await attempt(async () => add(await api.send(id, body))))) setText(body); // keep what they wrote
  };
  return (
    <Screen
      title={chat.otherName}
      scroll={false}
      right={<IconButton icon="flag-outline" label={t('report')} onPress={() => router.push(`/report?kind=user&id=${chat.otherId}&user=${chat.otherId}&name=${encodeURIComponent(chat.otherName)}`)} />}
      footer={
        <View style={[styles.row, { gap: 8, alignItems: 'flex-end' }]}>
          <TextInput
            value={text} onChangeText={setText} placeholder={t('writeMessage')} accessibilityLabel={t('writeMessage')} placeholderTextColor="#85747F"
            multiline rows={1} maxLength={1000} submitBehavior="submit" onSubmitEditing={send}
            style={[styles.input, { flex: 1, maxHeight: 120, textAlign: rtl ? 'right' : 'left' }]}
          />
          <Button label={t('send')} onPress={send} disabled={!text.trim()} />
        </View>
      }>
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
        renderItem={({ item: m }) => {
          const mine = m.sender === me?.id;
          return (
            <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', backgroundColor: mine ? C.primary : C.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 9 }}>
              <T color={mine ? C.white : C.ink}>{m.body}</T>
              <T size="small" color={mine ? '#F6D5E1' : C.muted}>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</T>
            </View>
          );
        }}
      />
    </Screen>
  );
}
