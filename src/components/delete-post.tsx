import { Pressable } from 'react-native';
import { confirm, useApp } from '../lib/app';
import type { Ask } from '../lib/types';
import { C, Icon, T, styles, type IconName } from './ui';

/** Asks first, deletes one of my posts, then says so. Resolves true once it is gone. `any`: the master account deletes someone's post. */
export function useDeletePost() {
  const { api, t, attempt, notify } = useApp();
  return async (kind: 'item' | 'need', id: string, any = false) => {
    if (!(await confirm(t(kind === 'item' ? 'deleteItemSure' : 'deleteNeedSure'), t('remove'), t('cancel')))) return false;
    const done = await attempt(() => (any ? api.deleteAnyPost(kind, id) : kind === 'item' ? api.deleteItem(id) : api.deleteNeed(id)));
    if (done) notify(t(any ? 'postRemoved' : 'postDeleted'));
    return done;
  };
}

/** Asks first, then takes back my request for an item. Resolves true once it is gone. */
export function useCancelAsk() {
  const { api, t, attempt, notify } = useApp();
  return async ({ id, status }: Pick<Ask, 'id' | 'status'>) => {
    if (!(await confirm(t(status === 'chosen' ? 'cancelChosenSure' : 'cancelAskSure'), t('cancelAsk'), t('keepAsk')))) return false;
    const done = await attempt(() => api.cancelAsk(id));
    if (done) notify(t('askCancelled'));
    return done;
  };
}

/** The small red button on my own posts and requests. It says Delete unless told otherwise. */
export function DeleteButton({ title, onPress, label, icon = 'trash-outline' }: { title: string; onPress(): unknown; label?: string; icon?: IconName }) {
  const { t } = useApp();
  const text = label ?? t('remove');
  return (
    <Pressable role="button" accessibilityLabel={`${text}: ${title}`} onPress={onPress} style={({ pressed }) => [styles.chip, { minHeight: 44, borderRadius: 22 }, pressed && { backgroundColor: C.surface }]}>
      <Icon name={icon} size={18} color={C.danger} />
      <T size="small" bold color={C.danger}>{text}</T>
    </Pressable>
  );
}
