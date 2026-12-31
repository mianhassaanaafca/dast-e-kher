import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmBox } from '../components/confirm-box';
import { AppCrash, ScreenCrash } from '../components/crash';
import { C, T } from '../components/ui';
import { AppProvider, canEnter, useApp } from '../lib/app';
import { useUpdateChecks } from '../lib/update';

SplashScreen.preventAutoHideAsync();
const showApp = () => void SplashScreen.hideAsync();
const MEMBERS_ONLY = ['(tabs)', 'location', 'item/[id]', 'chat/[id]', 'give', 'new-need', 'report', 'blocked', 'edit-name', 'edit-contact', 'manage'];

export { AppCrash as ErrorBoundary };
/** One screen that fails does not take the rest down. */
export const unstable_settings = { screenErrorBoundary: ScreenCrash };

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider onReady={showApp}>
        <Shell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

function Shell() {
  const { me, rtl, toast } = useApp();
  const inset = useSafeAreaInsets();
  useUpdateChecks();
  return (
    <View style={{ flex: 1, direction: rtl ? 'rtl' : 'ltr', backgroundColor: C.white }}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.white, direction: rtl ? 'rtl' : 'ltr' } }}>
        <Stack.Screen name="sign-in" />
        {/* Everything needs an account except sign-in and the public pages: get, privacy, terms and delete-account. */}
        <Stack.Protected guard={canEnter(me)} redirectTo="sign-in">
          {MEMBERS_ONLY.map((name) => <Stack.Screen key={name} name={name} />)}
        </Stack.Protected>
      </Stack>
      <ConfirmBox />
      {toast && (
        <View role="alert" style={{ position: 'absolute', start: 16, end: 16, bottom: inset.bottom + 84, alignItems: 'center', pointerEvents: 'none' }}>
          <View style={{ backgroundColor: C.ink, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 12, maxWidth: 480 }}>
            <T color={C.white}>{toast}</T>
          </View>
        </View>
      )}
    </View>
  );
}
