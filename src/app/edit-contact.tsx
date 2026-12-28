import { router, useLocalSearchParams } from 'expo-router';
import { ContactForm } from '../components/contact';
import { Notice, Screen } from '../components/ui';
import { useApp } from '../lib/app';

export default function EditContact() {
  const { api, t } = useApp();
  const kind = useLocalSearchParams<{ kind: string }>().kind === 'email' ? 'email' : 'phone';
  return (
    <Screen title={t(kind === 'email' ? 'emailLabel' : 'phoneLabel')}>
      <Notice icon="lock-closed">{t('private')}</Notice>
      <ContactForm
        kind={kind}
        onSend={api.changeContact}
        onConfirm={async (to, code) => {
          await api.confirmContact(to, code);
          router.replace('/account');
        }}
      />
    </Screen>
  );
}
