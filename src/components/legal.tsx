import { View } from 'react-native';
import { useApp } from '../lib/app';
import { C, Screen, T } from './ui';

/** These pages are also the public web addresses the stores ask for. English only, so there is one binding text. */
export function Legal({ title, sections }: { title: string; sections: [heading: string, text: string][] }) {
  const { lang } = useApp();
  return (
    <Screen title={title}>
      <T size="small" color={C.muted}>Dast-e-kher is a project of Orjonom Group. Last updated 31 December 2026.{lang === 'ur' ? ' یہ صفحہ انگریزی میں ہے۔' : ''}</T>
      {sections.map(([heading, text]) => (
        <View key={heading} style={{ gap: 6 }}>
          <T size="lead" bold heading>{heading}</T>
          <T>{text}</T>
        </View>
      ))}
    </Screen>
  );
}
