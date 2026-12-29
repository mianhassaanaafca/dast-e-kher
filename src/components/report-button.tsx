import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { useApp } from '../lib/app';
import type { ReportKind } from '../lib/types';
import { C, Icon, T, styles } from './ui';

/** A flag with the word "Report". Opens the page where a person chooses what is wrong. */
export function ReportButton({ kind, id, user, name }: { kind: ReportKind; id: string; user: string; name: string }) {
  const { t, needAccount } = useApp();
  return (
    <Pressable
      role="button"
      accessibilityLabel={t('report')}
      onPress={() => needAccount() && router.push(`/report?kind=${kind}&id=${id}&user=${user}&name=${encodeURIComponent(name)}`)}
      style={({ pressed }) => [styles.chip, { minHeight: 44, borderRadius: 22 }, pressed && { backgroundColor: C.line }]}>
      <Icon name="flag-outline" size={18} color={C.danger} />
      <T size="small" bold color={C.danger}>{t('report')}</T>
    </Pressable>
  );
}
