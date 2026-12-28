import { View } from 'react-native';
import { useApp } from '../lib/app';
import type { Item } from '../lib/types';
import { C, Icon, T, Tag } from './ui';

const STEPS = ['available', 'reserved', 'given'] as const;

/** Where a post stands: open, then reserved for someone, then given and closed. */
export function Steps({ status }: { status: Item['status'] }) {
  const { t } = useApp();
  if (status === 'hidden') return <Tag tone="warn" label={t('hidden')} />;
  const at = STEPS.indexOf(status);
  return (
    <View accessible accessibilityLabel={`${t('status')}: ${t(status)}`} style={{ flexDirection: 'row', gap: 6, paddingVertical: 6 }}>
      {STEPS.map((s, i) => (
        <View key={s} style={{ flex: 1, gap: 6 }}>
          <View style={{ height: 5, borderRadius: 3, backgroundColor: i <= at ? C.ok : C.line }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {i < at && <Icon name="checkmark" size={14} color={C.ok} />}
            <T size="small" bold={i === at} color={i === at ? C.ok : C.muted} style={{ flexShrink: 1 }}>{t(s)}</T>
          </View>
        </View>
      ))}
    </View>
  );
}
