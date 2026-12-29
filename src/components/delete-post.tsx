import { Pressable } from 'react-native';
import { confirm, useApp } from '../lib/app';
import { C, Icon, T, styles } from './ui';

/** Asks first, deletes one of my posts, then says so. Resolves true once it is gone. */
export function useDeletePost() {
  const { api, t, attempt, notify } = useApp();
  return async (kind: 'item' | 'need', id: string) => {
    if (!(await confirm(t(kind === 'item' ? 'deleteItemSure' : 'deleteNeedSure'), t('remove'), t('cancel')))) return false;
    const done = await attempt(() => (kind === 'item' ? api.deleteItem(id) : api.deleteNeed(id)));
    if (done) notify(t('postDeleted'));
    return done;
  };
}

/** The small red Delete button shown on my own posts. */
export function DeleteButton({ title, onPress }: { title: string; onPress(): unknown }) {
  const { t } = useApp();
  return (
    <Pressable role="button" accessibilityLabel={`${t('remove')}: ${title}`} onPress={onPress} style={({ pressed }) => [styles.chip, { minHeight: 44, borderRadius: 22 }, pressed && { backgroundColor: C.surface }]}>
      <Icon name="trash-outline" size={18} color={C.danger} />
      <T size="small" bold color={C.danger}>{t('remove')}</T>
    </Pressable>
  );
}
