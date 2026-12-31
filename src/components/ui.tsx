import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../lib/app';
import { CATEGORIES, type Category } from '../lib/types';

/** The blue and green of the logo. White text is readable on `primary` and `green`, dark text on `accent`. */
export const C = {
  primary: '#0A3D8F', primarySoft: '#E5EFFC', accent: '#A5DB2E', green: '#34790A', ink: '#10213F', muted: '#53617A',
  line: '#DCE4EE', border: '#A6B4C8', hint: '#66748A', surface: '#F4F8FC', white: '#FFFFFF', danger: '#B3261E', ok: '#2C6A08', okSoft: '#E6F5CF',
};
export type IconName = ComponentProps<typeof Ionicons>['name'];

const CATEGORY_LOOK: Record<Category, { icon: IconName; bg: string; fg: string }> = {
  clothes: { icon: 'shirt', bg: '#E5EFFC', fg: '#0A3D8F' },
  books: { icon: 'book', bg: '#DDF1F7', fg: '#0B5C78' },
  furniture: { icon: 'bed', bg: '#FDF0CF', fg: '#7A5200' },
  electronics: { icon: 'tv', bg: '#DDF3EE', fg: '#0B6B5D' },
  kitchen: { icon: 'restaurant', bg: '#FDE6DA', fg: '#9A3B0E' },
  sports: { icon: 'bicycle', bg: '#E4EAFB', fg: '#2F4BA0' },
  plants: { icon: 'leaf', bg: '#E3F2DA', fg: '#3A6B16' },
  building: { icon: 'hammer', bg: '#FDF0CF', fg: '#7A5200' },
  food: { icon: 'nutrition', bg: '#FDE6DA', fg: '#9A3B0E' },
  pets: { icon: 'paw', bg: '#EFE5FA', fg: '#6A3AA2' },
  other: { icon: 'cube', bg: '#E8ECF2', fg: '#475569' },
};

export function Icon({ name, size = 22, color = C.ink }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

const SIZES = { small: 13, body: 16, lead: 18, title: 24 } as const;
type TProps = {
  children: ReactNode; size?: keyof typeof SIZES; bold?: boolean; color?: string; center?: boolean;
  lines?: number; heading?: boolean; style?: StyleProp<TextStyle>; onPress?: () => void;
};
/** Text that follows the chosen language's direction. */
export function T({ children, size = 'body', bold, color = C.ink, center, lines, heading, style, onPress }: TProps) {
  const { rtl } = useApp();
  return (
    <Text
      numberOfLines={lines}
      onPress={onPress}
      role={heading ? 'heading' : onPress ? 'link' : undefined}
      style={[{
        fontSize: SIZES[size], lineHeight: SIZES[size] * (rtl ? 1.8 : 1.4), color, fontWeight: bold ? '700' : '400',
        textAlign: center ? 'center' : rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr',
      }, style]}>
      {children}
    </Text>
  );
}

type ButtonProps = {
  label: string; onPress(): unknown; kind?: 'primary' | 'give' | 'outline' | 'quiet' | 'danger' | 'black';
  icon?: IconName; disabled?: boolean; style?: StyleProp<ViewStyle>;
};
/** A file to download. On the web it is a real link in the same page: browsers inside apps such as WhatsApp block new windows. */
export function DownloadButton({ label, url }: { label: string; url: string }) {
  const web = Platform.OS === 'web';
  return (
    <Pressable
      role={web ? 'link' : 'button'}
      accessibilityLabel={label}
      onPress={web ? undefined : () => Linking.openURL(url)}
      {...(web ? { href: url } : null)}
      style={({ pressed }) => [styles.button, { backgroundColor: C.white, borderColor: C.border, opacity: pressed ? 0.8 : 1 }]}>
      <Icon name="download-outline" size={20} />
      <T bold center style={{ flexShrink: 1 }}>{label}</T>
    </Pressable>
  );
}

/** Shows a spinner and ignores further taps until onPress finishes. */
export function Button({ label, onPress, kind = 'primary', icon, disabled, style }: ButtonProps) {
  const [busy, setBusy] = useState(false);
  const off = disabled || busy;
  const look = {
    primary: { bg: C.primary, fg: C.white, border: C.primary },
    give: { bg: C.green, fg: C.white, border: C.green },
    outline: { bg: C.white, fg: C.ink, border: C.border },
    quiet: { bg: 'transparent', fg: C.primary, border: 'transparent' },
    danger: { bg: C.white, fg: C.danger, border: C.danger },
    black: { bg: '#000000', fg: C.white, border: '#000000' },
  }[kind];
  return (
    <Pressable
      role="button"
      accessibilityLabel={label}
      disabled={off}
      onPress={async () => {
        setBusy(true);
        try { await onPress(); } finally { setBusy(false); }
      }}
      style={({ pressed }) => [styles.button, { backgroundColor: look.bg, borderColor: look.border, opacity: off ? 0.55 : pressed ? 0.8 : 1 }, style]}>
      {busy ? <ActivityIndicator color={look.fg} /> : icon && <Icon name={icon} size={20} color={look.fg} />}
      <T bold color={look.fg} center style={{ flexShrink: 1 }}>{label}</T>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color = C.ink }: { icon: IconName; label: string; onPress(): void; color?: string }) {
  return (
    <Pressable role="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: C.line }]}>
      <Icon name={icon} color={color} />
    </Pressable>
  );
}

export function Field({ label, hint, error, style, ...input }: { label: string; hint?: string; error?: string | false } & TextInputProps) {
  const { rtl } = useApp();
  const [focused, setFocused] = useState(false);
  const ltr = input.keyboardType && input.keyboardType !== 'default'; // numbers and emails always read left to right
  return (
    <View style={{ gap: 6 }}>
      <T bold>{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={C.hint}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...input}
        style={[styles.input, { textAlign: rtl && !ltr ? 'right' : 'left', borderColor: error ? C.danger : focused ? C.primary : C.border }, input.multiline && { minHeight: 96, textAlignVertical: 'top' }, style]}
      />
      {error ? <T size="small" color={C.danger}>{error}</T> : hint ? <T size="small" color={C.muted}>{hint}</T> : null}
    </View>
  );
}

export function Chip({ label, icon, on, onPress }: { label: string; icon?: IconName; on: boolean; onPress(): void }) {
  return (
    <Pressable role="button" aria-pressed={on} accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={onPress} style={[styles.chip, on && { backgroundColor: C.primary, borderColor: C.primary }]}>
      {icon && <Icon name={icon} size={16} color={on ? C.white : C.muted} />}
      <T size="small" bold color={on ? C.white : C.ink}>{label}</T>
    </Pressable>
  );
}

/** Category chips. With `all`, scrolls sideways and includes an "All" choice; otherwise wraps for use in forms. */
export function CategoryPicker({ value, onChange, all }: { value: Category | null; onChange(c: Category | null): void; all?: boolean }) {
  const { t } = useApp();
  const chips = CATEGORIES.map((c) => <Chip key={c} label={t(c)} icon={CATEGORY_LOOK[c].icon} on={value === c} onPress={() => onChange(c)} />);
  if (!all) return <View style={styles.wrap}>{chips}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} style={{ flexGrow: 0 }}>
      <Chip label={t('everything')} on={!value} onPress={() => onChange(null)} />
      {chips}
    </ScrollView>
  );
}

/** The item's photo, or a category picture when there is none. */
export function Photo({ uri, category, label, style, iconSize = 44 }: { uri?: string; category: Category; label: string; style?: StyleProp<ViewStyle>; iconSize?: number }) {
  const look = CATEGORY_LOOK[category];
  return (
    <View style={[{ backgroundColor: look.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, style]}>
      {uri ? <Image source={uri} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} accessibilityLabel={label} /> : <Icon name={look.icon} size={iconSize} color={look.fg} />}
    </View>
  );
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.42, fontWeight: '700', color: C.ink }}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

export const STATUS_TONE = { available: 'ok', reserved: 'warn', given: 'plain', hidden: 'warn' } as const;
export function Tag({ label, tone = 'plain', icon }: { label: string; tone?: 'plain' | 'ok' | 'warn'; icon?: IconName }) {
  const [bg, fg] = { plain: [C.line, C.ink], ok: [C.okSoft, C.ok], warn: ['#FDF0CF', '#7A5200'] }[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {icon && <Icon name={icon} size={14} color={fg} />}
      <T size="small" bold color={fg}>{label}</T>
    </View>
  );
}

export function Notice({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <View style={styles.notice}>
      <Icon name={icon} size={20} color="#7A5200" />
      <T size="small" style={{ flex: 1 }}>{children}</T>
    </View>
  );
}

export function Empty({ icon, title, hint, action }: { icon: IconName; title: string; hint?: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', padding: 32, gap: 8 }}>
      <Icon name={icon} size={44} color={C.primary} />
      <T size="lead" bold center>{title}</T>
      {hint && <T color={C.muted} center style={{ maxWidth: 360 }}>{hint}</T>}
      {action && <View style={{ marginTop: 8 }}>{action}</View>}
    </View>
  );
}

/** Spinner while loading, or a retry button when loading failed. */
export function Loading({ failed, retry }: { failed?: boolean; retry(): unknown }) {
  const { t } = useApp();
  if (failed) return <Empty icon="cloud-offline" title={t('e_generic')} action={<Button kind="outline" label={t('retry')} onPress={retry} />} />;
  return <ActivityIndicator color={C.primary} style={{ margin: 48 }} />;
}

/** The bottom of a list that loads in pages. */
export function MoreRows({ adding, stuck, more }: { adding?: boolean; stuck?: boolean; more(): unknown }) {
  const { t } = useApp();
  if (adding) return <ActivityIndicator color={C.primary} accessibilityLabel={t('loading')} style={{ margin: 16 }} />;
  if (stuck) return <Button kind="outline" label={t('retry')} onPress={more} style={{ alignSelf: 'center', margin: 16 }} />;
  return null;
}

/** A pushed screen: title bar with a back button, and a centred column that stays readable on desktop. */
export function Screen({ title, right, children, footer, scroll = true, back = true }: { title: string; right?: ReactNode; children: ReactNode; footer?: ReactNode; scroll?: boolean; back?: boolean }) {
  const { t, rtl } = useApp();
  const inset = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.white }}>
      <View style={[styles.bar, { paddingTop: inset.top + 6 }]}>
        {back && <IconButton icon={rtl ? 'arrow-forward' : 'arrow-back'} label={t('back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
        <T size="lead" bold heading lines={1} style={{ flex: 1, paddingStart: back ? 0 : 8 }}>{title}</T>
        {right}
      </View>
      {scroll
        ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.column, { padding: 16, gap: 20, paddingBottom: footer ? 24 : inset.bottom + 32 }]}>{children}</ScrollView>
        : <View style={[styles.column, { flex: 1 }]}>{children}</View>}
      {footer && <View style={[styles.footer, { paddingBottom: inset.bottom + 12 }]}><View style={styles.column}>{footer}</View></View>}
    </KeyboardAvoidingView>
  );
}

export const styles = StyleSheet.create({
  button: { minHeight: 48, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 10, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16, color: C.ink, backgroundColor: C.white },
  chip: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: '#C2CDDB', borderRadius: 19, paddingHorizontal: 13, backgroundColor: C.white },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  notice: { flexDirection: 'row', gap: 10, backgroundColor: '#FDF0CF', borderRadius: 10, padding: 12, alignItems: 'flex-start' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: C.line },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  footer: { padding: 12, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.white },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
