import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { Avatar, Button, C, Empty, Field, Loading, Notice, Photo, Screen, T, Tag, styles } from '../../components/ui';
import { DeleteButton, useCancelAsk, useDeletePost } from '../../components/delete-post';
import { whereLine } from '../../components/place';
import { ReportButton } from '../../components/report-button';
import { Skeleton } from '../../components/skeleton';
import { Steps } from '../../components/steps';
import { confirm, useApp, useLoad } from '../../lib/app';
import type { Ask, Item } from '../../lib/types';
import { fullDate, monthYear } from '../(tabs)/account';

const CLOSED_DAYS = 3; // the server removes closed posts after this long

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, me, t, lang } = useApp();
  const { data, failed, reload } = useLoad(async () => {
    const item = await api.item(id);
    const mine = !!item && item.owner === me?.id;
    if (item && !mine) api.viewItem(id).catch(() => {});
    const myAsk = item && me && !mine ? await api.myAskFor(id) : null;
    return {
      item, mine, myAsk,
      asks: mine ? await api.asksFor(id) : [],
      chatId: myAsk ? (await api.chats()).find((c) => c.itemId === id)?.id : undefined,
    };
  }, [id, me?.id], `item ${id}`);

  const deletePost = useDeletePost();
  const remove = async () => {
    if (await deletePost('item', id, !data?.mine)) router.replace(data?.mine ? '/account' : '/');
  };

  if (!data) return <Screen title="">{failed ? <Loading failed retry={reload} /> : <Skeleton kind="post" />}</Screen>;
  const { item, mine, asks, myAsk, chatId } = data;
  if (!item) return <Screen title=""><Empty icon="gift-outline" title={t('gone')} /></Screen>;

  return (
    <Screen
      title={item.title}
      right={mine || me?.admin ? <DeleteButton title={item.title} onPress={remove} /> : <ReportButton kind="item" id={id} user={item.owner} name={item.ownerName} />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {(item.photos.length ? item.photos : [undefined]).map((uri, i) => (
          <Photo key={uri ?? i} uri={uri} category={item.category} label={item.title} iconSize={80} style={{ width: 300, height: 300, borderRadius: 14 }} />
        ))}
      </ScrollView>

      <View style={{ gap: 8 }}>
        <T size="title" bold heading>{item.title}</T>
        <View style={styles.wrap}>
          <Tag label={t(item.category)} />
          <Tag label={`${t('condition')}: ${t(item.condition)}`} />
          {item.audience !== 'both' && <Tag icon="people" label={t(item.audience === 'male' ? 'forMen' : 'forWomen')} />}
          {mine && <Tag icon="eye-outline" label={t('views', { n: item.views })} />}
        </View>
        <Steps status={item.status} />
        {item.status === 'given' && item.closedAt && <T size="small" color={C.muted}>{t('removedOn', { d: fullDate(new Date(Date.parse(item.closedAt) + CLOSED_DAYS * 864e5).toISOString(), lang) })}</T>}
        <T color={C.muted}>{whereLine(item, lang)}</T>
        {!!item.description && <T>{item.description}</T>}
      </View>

      {mine ? <Manage item={item} asks={asks} reload={reload} remove={remove} /> : (
        <>
          <View style={styles.row}>
            <Avatar name={item.ownerName} />
            <View>
              <T bold>{item.ownerName}</T>
              <T size="small" color={C.muted}>{t('memberSince', { d: monthYear(item.ownerSince, lang) })}</T>
            </View>
          </View>
          <AskBox item={item} ask={myAsk} chatId={chatId} reload={reload} />
        </>
      )}
      <Notice icon="shield-checkmark">{t('safety')}</Notice>
      <Button kind="quiet" icon="map-outline" label={t('meetPlaces')} onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`park or market near ${item.area}`)}`)} />
    </Screen>
  );
}

function AskBox({ item, ask, chatId, reload }: { item: Item; ask: Ask | null; chatId?: string; reload(): unknown }) {
  const { api, t, needAccount, attempt, notify } = useApp();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const cancelAsk = useCancelAsk();
  if (ask) {
    const text = ask.status === 'chosen' ? t('chosenYou') : ask.status === 'declined' ? t('notChosen') : t('asked');
    return (
      <View style={{ gap: 12 }}>
        <T bold>{text}</T>
        {chatId && <Button label={t('chat')} icon="chatbubbles" onPress={() => router.push(`/chat/${chatId}`)} />}
        {ask.status !== 'declined' && item.status !== 'given' && <Button kind="danger" icon="close-circle-outline" label={t('cancelAsk')} onPress={async () => { if (await cancelAsk(ask)) await reload(); }} />}
      </View>
    );
  }
  if (item.status !== 'available') return <T bold>{t(item.status === 'reserved' ? 'reservedNow' : 'gone')}</T>;
  if (!open) return <Button label={t('askFor')} icon="hand-left" onPress={() => needAccount() && setOpen(true)} />;
  const send = async () => {
    if (note.trim().length < 3) return notify(t('needNote'));
    if (await attempt(() => api.ask(item.id, note.trim()))) await reload();
  };
  return (
    <View style={{ gap: 14 }}>
      <Field label={t('askWhy')} hint={t('askHint')} value={note} onChangeText={setNote} multiline maxLength={500} autoFocus />
      <Button label={t('sendAsk')} onPress={send} />
    </View>
  );
}

function Manage({ item, asks, reload, remove }: { item: Item; asks: Ask[]; reload(): unknown; remove(): unknown }) {
  const { api, t, attempt } = useApp();
  const act = async (question: string, yes: string, action: () => Promise<unknown>) => {
    if (await confirm(question, yes, t('cancel'))) await attempt(action).then(reload);
  };
  const choose = (a: Ask) => act(t('chooseSure', { n: a.userName }), t('choose', { n: a.userName }), async () => router.push(`/chat/${await api.choose(a.id)}`));
  const chat = (a: Ask) => attempt(async () => router.push(`/chat/${await api.chatWith(a.id)}`));
  const open = item.status === 'available';
  return (
    <View style={{ gap: 14 }}>
      <T size="lead" bold heading>{t('whoAsked')}</T>
      {asks.length === 0 ? <T color={C.muted}>{t('noAsks')}</T> : open && <T color={C.muted}>{t('chatFirst')}</T>}
      {asks.map((a) => (
        <View key={a.id} style={{ gap: 8, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.line }}>
          <View style={styles.row}>
            <Avatar name={a.userName} size={36} />
            <T bold style={{ flex: 1 }}>{a.userName}</T>
            {a.status === 'chosen' && <Tag tone="ok" label={t(item.status === 'given' ? 'given' : 'reserved')} />}
            <ReportButton kind="user" id={a.userId} user={a.userId} name={a.userName} />
          </View>
          <T>{a.note}</T>
          <View style={styles.wrap}>
            {(open || item.status === 'reserved') && <Button icon="chatbubbles" label={t('chat')} onPress={() => chat(a)} />}
            {open && <Button kind="outline" label={t('choose', { n: a.userName })} onPress={() => choose(a)} />}
          </View>
        </View>
      ))}
      {item.status === 'reserved' && (
        <>
          <Button icon="checkmark" label={t('markGiven')} onPress={() => act(t('markGivenSure'), t('markGiven'), () => api.markGiven(item.id))} />
          <Button kind="outline" label={t('reopen')} onPress={() => attempt(() => api.reopen(item.id)).then(reload)} />
        </>
      )}
      <T size="lead" bold heading style={{ marginTop: 8 }}>{t('managePost')}</T>
      {(open || item.status === 'reserved') && <Button kind="outline" icon="checkmark-done" label={t('gaveOutside')} onPress={() => act(t('gaveOutsideSure'), t('closePost'), () => api.closeItem(item.id))} />}
      <Button kind="danger" icon="trash-outline" label={t('deletePost')} onPress={remove} />
    </View>
  );
}
