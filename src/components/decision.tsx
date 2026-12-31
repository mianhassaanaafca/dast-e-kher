import { View } from 'react-native';
import { confirm, useApp } from '../lib/app';
import type { Ask, Item } from '../lib/types';
import { Button, C, T, Tag, styles } from './ui';

/** Top of a chat about an item: the giver decides here, and the person who asked sees where things stand. */
export function Decision({ item, ask, talking, reload }: { item: Item; ask: Ask; talking: boolean; reload(): unknown }) {
  const { api, me, t, attempt } = useApp();
  const act = async (question: string, yes: string, action: () => Promise<unknown>) => {
    if (await confirm(question, yes, t('cancel'))) await attempt(action).then(reload);
  };
  const chosen = ask.status === 'chosen';
  const box = { padding: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.surface };

  if (item.owner !== me?.id) {
    const text = chosen ? (item.status === 'given' ? 'given' : 'chosenHere') : ask.status === 'declined' ? 'notChosen' : 'undecided';
    return <View style={box}><T bold={chosen}>{t(text)}</T></View>;
  }
  return (
    <View style={box}>
      {!talking && ( // later the messages need the space
        <>
          <T size="small" color={C.muted}>{t('theyWrote', { n: ask.userName })}</T>
          <T lines={3}>{ask.note}</T>
        </>
      )}
      {item.status === 'available' && (
        <Button kind="give" label={t('choose', { n: ask.userName })} icon="gift" onPress={() => act(t('chooseSure', { n: ask.userName }), t('choose', { n: ask.userName }), () => api.choose(ask.id))} />
      )}
      {item.status === 'reserved' && chosen && (
        <View style={styles.wrap}>
          <Button icon="checkmark" label={t('markGiven')} onPress={() => act(t('markGivenSure'), t('markGiven'), () => api.markGiven(item.id))} />
          <Button kind="outline" label={t('reopen')} onPress={() => attempt(() => api.reopen(item.id)).then(reload)} />
        </View>
      )}
      {item.status === 'reserved' && !chosen && <T color={C.muted}>{t('keptForOther')}</T>}
      {item.status === 'given' && <View style={styles.wrap}><Tag tone="ok" label={t('given')} /></View>}
    </View>
  );
}
