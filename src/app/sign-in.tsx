import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { About } from '../components/about';
import { ContactForm } from '../components/contact';
import { ProfileForm } from '../components/profile';
import { Button, C, Chip, Empty, Field, Screen, T, styles } from '../components/ui';
import { UpdateNotice } from '../components/update';
import { canEnter, useApp } from '../lib/app';
import { SIGN_IN, SUPPORT_EMAIL } from '../lib/config';
import { parseContact } from '../lib/contact';
import type { Contact } from '../lib/types';

export default function SignIn() {
  const { api, me, t, lang, setLang, attempt } = useApp();
  const [kind, setKind] = useState<Contact['kind']>(SIGN_IN.phone ? 'phone' : 'email');
  const [withPassword, setWithPassword] = useState(false);
  const done = canEnter(me);

  useEffect(() => {
    if (done) router.replace('/');
  }, [done]);

  if (me?.suspended) {
    return (
      <Screen title={t('appName')} back={false}>
        <Empty icon="ban-outline" title={t('suspended')} hint={t('suspendedHint')} />
        <Button icon="mail-outline" label={t('help')} onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
        <Button kind="outline" label={t('signOut')} onPress={() => attempt(() => api.signOut())} />
      </Screen>
    );
  }
  if (me) return <Screen title={t('aboutYou')} back={false}>{!done && <ProfileForm />}</Screen>;

  return (
    <Screen
      title={t('appName')}
      back={false}
      right={<Button kind="quiet" label={lang === 'en' ? 'اردو' : 'English'} onPress={() => setLang(lang === 'en' ? 'ur' : 'en')} />}>
      <UpdateNotice />
      <About />

      <View style={{ gap: 4 }}>
        <T size="title" bold heading>{t('signInTitle')}</T>
        <T color={C.muted}>{t('signInHint')}</T>
      </View>

      <View style={{ gap: 12 }}>
        {SIGN_IN.apple && <Button kind="black" icon="logo-apple" label={t('withApple')} onPress={() => attempt(() => api.signInWith('apple'))} />}
        {SIGN_IN.google && <Button kind="outline" icon="logo-google" label={t('withGoogle')} onPress={() => attempt(() => api.signInWith('google'))} />}
      </View>

      {(SIGN_IN.apple || SIGN_IN.google) && (SIGN_IN.phone || SIGN_IN.email) && <View style={styles.row}>
        <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
        <T color={C.muted}>{t('or')}</T>
        <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
      </View>}

      {SIGN_IN.phone && SIGN_IN.email && <View style={styles.wrap}>
        <Chip icon="call" label={t('phone')} on={kind === 'phone'} onPress={() => { setKind('phone'); setWithPassword(false); }} />
        <Chip icon="mail" label={t('email')} on={kind === 'email'} onPress={() => setKind('email')} />
      </View>}
      {withPassword ? <PasswordForm /> : (SIGN_IN.phone || SIGN_IN.email) && <ContactForm key={kind} kind={kind} onSend={api.sendCode} onConfirm={api.verifyCode} />}
      {SIGN_IN.email && kind === 'email' && <Button kind="quiet" label={t(withPassword ? 'useCode' : 'usePassword')} onPress={() => setWithPassword(!withPassword)} />}

      <View style={{ gap: 6 }}>
        <T size="small" color={C.muted}>{t('agree')}</T>
        <View style={[styles.wrap, { gap: 20 }]}>
          <T size="small" bold color={C.primary} onPress={() => router.push('/terms')}>{t('terms')}</T>
          <T size="small" bold color={C.primary} onPress={() => router.push('/privacy')}>{t('privacy')}</T>
          <T size="small" bold color={C.primary} onPress={() => router.push('/get')}>{t('getApp')}</T>
        </View>
      </View>
    </Screen>
  );
}

/** For accounts you create with a password in Supabase, such as the one app reviewers use. */
function PasswordForm() {
  const { api, t, attempt } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const submit = () => attempt(async () => {
    const to = parseContact('email', email);
    if (!to) throw new Error('bad_password');
    await api.signInWithPassword(to.value, password);
  });
  return (
    <View style={{ gap: 14 }}>
      <Field label={t('emailLabel')} value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" autoCapitalize="none" autoCorrect={false} />
      <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" autoCapitalize="none" onSubmitEditing={submit} />
      <Button label={t('signIn')} disabled={!email || !password} onPress={submit} />
    </View>
  );
}
