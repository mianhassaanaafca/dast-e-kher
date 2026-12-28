import { router } from 'expo-router';
import { NameForm } from '../components/name';
import { Screen } from '../components/ui';
import { useApp } from '../lib/app';

export default function EditName() {
  const { t } = useApp();
  return <Screen title={t('name')}><NameForm onDone={() => router.replace('/account')} /></Screen>;
}
