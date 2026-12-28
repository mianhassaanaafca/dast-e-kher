import { View } from 'react-native';
import { Avatar, Button, Empty, Loading, Screen, T, styles } from '../components/ui';
import { useApp, useLoad } from '../lib/app';

export default function Blocked() {
  const { api, t, attempt } = useApp();
  const { data, failed, reload } = useLoad(() => api.blocked(), []);
  return (
    <Screen title={t('blockedPeople')}>
      {!data ? <Loading failed={failed} retry={reload} /> : data.length === 0 ? <Empty icon="ban-outline" title={t('noBlocked')} /> : data.map((p) => (
        <View key={p.id} style={styles.row}>
          <Avatar name={p.name} />
          <T bold style={{ flex: 1 }}>{p.name}</T>
          <Button kind="outline" label={t('unblock')} onPress={() => attempt(() => api.unblock(p.id)).then(reload)} />
        </View>
      ))}
    </Screen>
  );
}
