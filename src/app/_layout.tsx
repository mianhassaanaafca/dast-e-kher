import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, T } from '../components/ui';
import { AppProvider, useApp } from '../lib/app';

SplashScreen.preventAutoHideAsync();
const showApp = () => void SplashScreen.hideAsync();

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
  const { rtl, toast } = useApp();
  const inset = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, direction: rtl ? 'rtl' : 'ltr', backgroundColor: C.white }}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.white, direction: rtl ? 'rtl' : 'ltr' } }} />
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
