import { Redirect, Tabs } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, Icon, type IconName } from '../../components/ui';
import { useApp } from '../../lib/app';
import type { Key } from '../../lib/i18n';

const TABS: { name: string; label: Key; icon: 'home' | 'hand-left' | 'chatbubbles' | 'person' }[] = [
  { name: 'index', label: 'home', icon: 'home' },
  { name: 'needs', label: 'needs', icon: 'hand-left' },
  { name: 'chats', label: 'chats', icon: 'chatbubbles' },
  { name: 'account', label: 'account', icon: 'person' },
];

export default function TabLayout() {
  const { t, place, rtl } = useApp();
  const wide = useWindowDimensions().width >= 900; // desktop windows get a side menu
  const inset = useSafeAreaInsets();
  if (!place) return <Redirect href="/location" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? (rtl ? 'right' : 'left') : 'bottom',
        tabBarActiveTintColor: C.primary,
        tabBarInactiveTintColor: C.muted,
        tabBarLabelStyle: { fontSize: wide ? 15 : 12, fontWeight: '600' },
        tabBarActiveBackgroundColor: wide ? C.primarySoft : undefined,
        tabBarStyle: wide ? { width: 220, minWidth: 220 } : { height: 62 + inset.bottom, paddingTop: 4 },
        sceneStyle: { backgroundColor: C.white },
      }}>
      {TABS.map(({ name, label, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{ title: t(label), tabBarIcon: ({ color, size, focused }) => <Icon name={(focused ? icon : `${icon}-outline`) as IconName} size={size} color={String(color)} /> }}
        />
      ))}
    </Tabs>
  );
}
