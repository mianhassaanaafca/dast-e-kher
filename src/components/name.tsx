import { useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../lib/app';
import { Button, Field } from './ui';

export function NameForm({ onDone }: { onDone?(): void }) {
  const { api, me, t, attempt } = useApp();
  const [name, setName] = useState(me?.name ?? '');
  const save = async () => {
    if (await attempt(() => api.setName(name.trim()))) onDone?.();
  };
  return (
    <View style={{ gap: 14 }}>
      <Field label={t('name')} hint={t('nameHint')} value={name} onChangeText={setName} maxLength={40} autoComplete="name" autoFocus />
      <Button label={t('save')} disabled={name.trim().length < 2} onPress={save} />
    </View>
  );
}
