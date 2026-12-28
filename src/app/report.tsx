import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Button, Screen, T } from '../components/ui';
import { confirm, useApp } from '../lib/app';
import type { Key } from '../lib/i18n';
import type { ReportKind } from '../lib/types';

const REASONS: Key[] = ['rSelling', 'rFake', 'rOffensive', 'rUnsafe', 'rHarass'];

export default function Report() {
  const { api, t, attempt, notify } = useApp();
  const { kind, id, user, name } = useLocalSearchParams<{ kind: ReportKind; id: string; user: string; name: string }>();

  const report = async (reason: Key) => {
    if (!(await attempt(() => api.report(kind, id, reason)))) return;
    notify(t('reported'));
    router.back();
  };
  const block = async () => {
    if (!(await confirm(t('blockSure', { n: name }), t('block'), t('cancel')))) return;
    if (!(await attempt(() => api.block(user)))) return;
    notify(t('blockedDone'));
    router.replace('/');
  };
  return (
    <Screen title={t('report')}>
      <View style={{ gap: 10 }}>
        <T size="lead" bold heading>{t('reportWhy')}</T>
        {REASONS.map((r) => <Button key={r} kind="outline" label={t(r)} onPress={() => report(r)} />)}
      </View>
      <Button kind="danger" icon="ban" label={`${t('block')}: ${name}`} onPress={block} />
    </Screen>
  );
}
