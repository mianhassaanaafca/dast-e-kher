import { useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../lib/app';
import { parseContact } from '../lib/contact';
import type { Contact } from '../lib/types';
import { Button, C, Field, T } from './ui';

/** Enter a phone or email, receive a code, confirm it. Used for sign-in and for changing contact details. */
export function ContactForm({ kind, onSend, onConfirm }: { kind: Contact['kind']; onSend(to: Contact): Promise<void>; onConfirm(to: Contact, code: string): Promise<void> }) {
  const { t, attempt } = useApp();
  const [typed, setTyped] = useState('');
  const [code, setCode] = useState('');
  const [bad, setBad] = useState(false);
  const [sentTo, setSentTo] = useState<Contact | null>(null);

  const send = async () => {
    const to = parseContact(kind, typed);
    setBad(!to);
    if (to && (await attempt(() => onSend(to)))) setSentTo(to);
  };

  if (!sentTo) {
    const phone = kind === 'phone';
    return (
      <View style={{ gap: 14 }}>
        <Field
          label={t(phone ? 'phoneLabel' : 'emailLabel')} hint={phone ? t('phoneHint') : undefined} placeholder={phone ? undefined : t('emailHint')}
          error={bad && t('e_contact')} value={typed} onChangeText={setTyped} onSubmitEditing={send}
          keyboardType={phone ? 'phone-pad' : 'email-address'} autoComplete={phone ? 'tel' : 'email'} autoCapitalize="none" autoCorrect={false}
        />
        <Button label={t('sendCode')} onPress={send} />
      </View>
    );
  }
  const confirm = () => attempt(() => onConfirm(sentTo, code.trim()));
  return (
    <View style={{ gap: 14 }}>
      <T color={C.muted}>{t('codeSent', { c: sentTo.value })}</T>
      <Field label={t('codeLabel')} value={code} onChangeText={setCode} onSubmitEditing={confirm} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={10} autoFocus style={{ fontSize: 22, letterSpacing: 6 }} />
      <Button label={t('verify')} disabled={code.trim().length < 4} onPress={confirm} />
      <Button kind="quiet" label={t('resend')} onPress={send} />
      <Button kind="quiet" label={t('changeIt')} onPress={() => { setSentTo(null); setCode(''); }} />
    </View>
  );
}
