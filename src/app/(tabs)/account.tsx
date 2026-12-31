import { router, type Href } from 'expo-router';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DeleteButton, useCancelAsk, useDeletePost } from '../../components/delete-post';
import { Avatar, Button, C, Icon, Photo, STATUS_TONE, T, Tag, styles, type IconName } from '../../components/ui';
import { confirm, useApp, useLoad } from '../../lib/app';
import { SIGN_IN, SITE_URL, SUPPORT_EMAIL } from '../../lib/config';
import type { Category, MyAsk } from '../../lib/types';
import { BUILD, CAN_UPDATE, checkForUpdate, downloadUpdate, useUpdateAvailable } from '../../lib/update';

export default function Account() {
  const { api, me, t, lang, setLang, place, attempt, notify } = useApp();
  const inset = useSafeAreaInsets();
  const updateReady = useUpdateAvailable();
  const { data, reload } = useLoad(
    async () => {
      if (!me) return { items: [], needs: [], asks: [] };
      const [items, needs, asks] = await Promise.all([api.myItems(), api.myNeeds(), api.myAsks()]);
      return { items, needs, asks };
    },
    [me?.id],
  );

  const deletePost = useDeletePost();
  const removePost = async (kind: 'item' | 'need', id: string) => {
    if (await deletePost(kind, id)) await reload();
  };
  const cancelAsk = useCancelAsk();
  const takeBack = async (a: MyAsk) => {
    if (await cancelAsk(a)) await reload();
  };
  const remove = async () => {
    if (!(await confirm(t('deleteSure'), t('deleteAccount'), t('cancel')))) return;
    if (await attempt(() => api.deleteAccount())) notify(t('deleted'));
  };

  const update = () => attempt(async () => {
    if (updateReady) await downloadUpdate();
    else if (!(await checkForUpdate())) notify(t('upToDate'));
  });

  return (
    <ScrollView contentContainerStyle={[styles.column, { paddingTop: inset.top + 16, paddingBottom: 40, gap: 28 }]}>
      <T size="title" bold heading style={{ paddingHorizontal: 16 }}>{t('account')}</T>

      {me ? (
        <Group title={t('profile')} note={t('publicName')}>
          <View style={[styles.row, { padding: 16 }]}>
            <Avatar name={me.name} size={60} />
            <View style={{ flex: 1 }}>
              <T size="lead" bold lines={1}>{me.name}</T>
              <T size="small" color={C.muted}>{t('memberSince', { d: monthYear(me.since, lang) })}</T>
            </View>
          </View>
          <Row icon="person-outline" label={t('name')} value={me.name} action={t('change')} to="/edit-name" />
          {(SIGN_IN.phone || me.phone) && <Row icon="call-outline" label={t('phoneLabel')} value={me.phone ?? t('notAdded')} ltr={!!me.phone} action={t(me.phone ? 'change' : 'add')} to="/edit-contact?kind=phone" />}
          <Row icon="mail-outline" label={t('emailLabel')} value={me.email ?? t('notAdded')} ltr={!!me.email} action={t(me.email ? 'change' : 'add')} to="/edit-contact?kind=email" />
          {me.gender && <Row icon={me.gender} label={t('gender')} value={t(me.gender)} />}
          {me.born && <Row icon="calendar-outline" label={t('bornLabel')} value={fullDate(me.born, lang)} />}
        </Group>
      ) : (
        <View style={{ marginHorizontal: 16, padding: 20, gap: 12, borderRadius: 14, backgroundColor: C.primarySoft }}>
          <T size="lead" bold>{t('signInTitle')}</T>
          <T>{t('tagline')}</T>
          <Button label={t('signIn')} onPress={() => router.push('/sign-in')} />
        </View>
      )}

      {me && (
        <>
          <Group title={t('myItems')}>
            {data?.items.map((i) => (
              <Post key={i.id} id={i.id} title={i.title} photo={i.photos[0]} category={i.category} action={<DeleteButton title={i.title} onPress={() => removePost('item', i.id)} />}>
                <Tag label={t(i.status)} tone={STATUS_TONE[i.status]} />
                <Tag icon="eye-outline" label={t('views', { n: i.views })} />
                {i.status === 'available' && i.asks > 0 && <Tag label={t('requests', { n: i.asks })} tone="ok" />}
              </Post>
            ))}
            {data?.items.length === 0 && <Nothing action={t('giveTitle')} to="/give" />}
          </Group>
          <Group title={t('myNeeds')}>
            {data?.needs.map((n) => (
              <Post key={n.id} title={n.title} category={n.category} action={<DeleteButton title={n.title} onPress={() => removePost('need', n.id)} />}>
                <Tag label={t(n.category)} />
              </Post>
            ))}
            {data?.needs.length === 0 && <Nothing action={t('askNeed')} to="/new-need" />}
          </Group>
          <Group title={t('myAsks')}>
            {data?.asks.map((a) => (
              <Post key={a.id} id={a.itemId} title={a.title} photo={a.photos[0]} category={a.category} action={a.status !== 'declined' && a.itemStatus !== 'given' && <DeleteButton icon="close-circle-outline" label={t('cancel')} title={a.title} onPress={() => takeBack(a)} />}>
                <Tag label={t(a.status)} tone={a.status === 'chosen' ? 'ok' : 'plain'} />
              </Post>
            ))}
            {data?.asks.length === 0 && <Nothing action={t('seeItems')} to="/" />}
          </Group>
        </>
      )}

      <Group title={t('settings')}>
        {me?.admin && <Row icon="shield-checkmark-outline" label={t('allPosts')} value={t('masterAccount')} to="/manage" />}
        <Row icon="location-outline" label={t('location')} value={place?.area} to="/location" />
        <Row icon="language-outline" label={t('language')} value={lang === 'en' ? 'English' : 'اردو'} action={lang === 'en' ? 'اردو' : 'English'} onPress={() => setLang(lang === 'en' ? 'ur' : 'en')} />
        {me && <Row icon="ban-outline" label={t('blockedPeople')} to="/blocked" />}
        {SITE_URL && <Row icon="logo-whatsapp" label={t('getApp')} value={t('shareWhatsapp')} to="/get" />}
        {CAN_UPDATE && <Row icon="refresh-outline" label={t('appVersion')} value={updateReady ? t('updateTitle') : String(BUILD)} action={t(updateReady ? 'updateNow' : 'checkUpdate')} onPress={update} />}
        <Row icon="help-circle-outline" label={t('help')} value={SUPPORT_EMAIL} ltr onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
        <Row icon="lock-closed-outline" label={t('privacy')} to="/privacy" />
        <Row icon="document-text-outline" label={t('terms')} to="/terms" />
      </Group>

      {me && (
        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          <Button kind="outline" icon="log-out-outline" label={t('signOut')} onPress={() => attempt(() => api.signOut())} />
          <Button kind="danger" icon="trash-outline" label={t('deleteAccount')} onPress={remove} />
        </View>
      )}
      <T size="small" color={C.muted} center style={{ paddingHorizontal: 16 }}>{t('projectOf')}</T>
    </ScrollView>
  );
}

function Nothing({ action, to }: { action: string; to: Href }) {
  const { t } = useApp();
  return (
    <View style={[styles.wrap, { padding: 16, alignItems: 'center', justifyContent: 'space-between' }]}>
      <T color={C.muted}>{t('nothingYet')}</T>
      <Button kind="quiet" label={action} onPress={() => router.navigate(to)} />
    </View>
  );
}

export const fullDate = (iso: string, lang: string) => new Date(iso).toLocaleDateString(lang === 'ur' ? 'ur-PK' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
export const monthYear = (iso: string, lang: string) => new Date(iso).toLocaleDateString(lang === 'ur' ? 'ur-PK' : 'en-GB', { month: 'long', year: 'numeric' });

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ paddingHorizontal: 16 }}>
        <T size="lead" bold heading>{title}</T>
      </View>
      <View style={{ borderBottomWidth: 1, borderBottomColor: C.line }}>{children}</View>
      {note && <T size="small" color={C.muted} style={{ paddingHorizontal: 16 }}>{note}</T>}
    </View>
  );
}

function Row({ icon, label, value, action, to, onPress, ltr }: { icon: IconName; label: string; value?: string; action?: string; to?: Href; onPress?(): void; ltr?: boolean }) {
  const { rtl } = useApp();
  const fixed = !to && !onPress;
  return (
    <Pressable
      role={fixed ? undefined : 'button'}
      disabled={fixed}
      accessibilityLabel={[label, value, action].filter(Boolean).join(', ')}
      onPress={onPress ?? (() => to && router.push(to))}
      style={({ pressed }) => [styles.row, { paddingHorizontal: 16, paddingVertical: 10, minHeight: 56, borderTopWidth: 1, borderTopColor: C.line }, pressed && { backgroundColor: C.surface }]}>
      <Icon name={icon} color={C.muted} />
      <View style={{ flex: 1 }}>
        <T>{label}</T>
        {value && <T size="small" color={C.muted} lines={1} style={ltr && { writingDirection: 'ltr' }}>{value}</T>}
      </View>
      {action ? <T bold color={C.primary}>{action}</T> : !fixed && <Icon name={rtl ? 'chevron-back' : 'chevron-forward'} size={18} color={C.muted} />}
    </Pressable>
  );
}

function Post({ id, title, photo, category, action, children }: { id?: string; title: string; photo?: string; category: Category; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={[styles.row, { paddingEnd: 16, borderTopWidth: 1, borderTopColor: C.line }]}>
    <Pressable role={id ? 'link' : undefined} disabled={!id} accessibilityLabel={id && title} onPress={() => router.push(`/item/${id}`)} style={({ pressed }) => [styles.row, { flex: 1, paddingStart: 16, paddingVertical: 10 }, pressed && { backgroundColor: C.surface }]}>
      <Photo uri={photo} category={category} label={title} iconSize={24} style={{ width: 56, height: 56, borderRadius: 8 }} />
      <View style={{ flex: 1, gap: 4 }}>
        <T bold lines={1}>{title}</T>
        <View style={styles.wrap}>{children}</View>
      </View>
    </Pressable>
    {action}
    </View>
  );
}
