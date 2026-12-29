import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ChevronLeft, type LucideIcon, Search } from 'lucide-react-native';
import type { PropsWithChildren, ReactNode } from 'react';
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text as RNText, TextInput, type TextInputProps, type TextProps, View, type ViewProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorText } from '@/lib/errors';
import { initials } from '@/lib/format';
import { color, font, MAX_WIDTH, NAV_SPACE } from './theme';

// ---------- текст ----------

type Variant = 'title' | 'heading' | 'body' | 'strong' | 'note' | 'big';

export function Text({ v = 'body', tint, style, ...rest }: TextProps & { v?: Variant; tint?: string }) {
  return (
    <RNText
      accessibilityRole={v === 'title' || v === 'heading' ? 'header' : undefined}
      {...rest}
      style={[type[v], tint ? { color: tint } : null, style]}
    />
  );
}

const type = StyleSheet.create({
  title: { fontFamily: font.bold, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, color: color.ink },
  heading: { fontFamily: font.bold, fontSize: 18, lineHeight: 24, color: color.ink },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: color.ink },
  strong: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: color.ink },
  note: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: color.mute },
  big: { fontFamily: font.bold, fontSize: 42, lineHeight: 48, letterSpacing: -1, color: color.ink },
});

// ---------- экран ----------

export function Screen({ children, nav, refreshing, onRefresh, footer, dark }: PropsWithChildren<{
  /** Под экраном плавающая навигация. */
  nav?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  footer?: ReactNode;
  dark?: boolean;
}>) {
  const inset = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={[s.screen, dark && { backgroundColor: '#0d0d0c' }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} /> : undefined}
        contentContainerStyle={[s.content, { paddingTop: inset.top + 16, paddingBottom: inset.bottom + (nav ? NAV_SPACE + 12 : 28) }]}>
        {children}
      </ScrollView>
      {dark ? <StatusBar style="light" /> : null}
      {footer ? <View style={[s.footer, { paddingBottom: inset.bottom + 12 }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

export function Header({ title, right }: { title?: string; right?: ReactNode }) {
  return (
    <View style={s.header}>
      <IconButton icon={ChevronLeft} label="Назад" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      {title ? <Text v="strong" accessibilityRole="header" style={s.headerTitle} numberOfLines={1}>{title}</Text> : null}
      <View style={s.headerRight}>{right}</View>
    </View>
  );
}

export function Title({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <View style={{ gap: 4, marginBottom: 2 }}>
      <Text v="title">{children}</Text>
      {note ? <Text v="note" style={{ fontSize: 14 }}>{note}</Text> : null}
    </View>
  );
}

// ---------- блоки ----------

export const Row = ({ style, ...rest }: ViewProps) => <View {...rest} style={[s.row, style]} />;
export const Fill = ({ style, ...rest }: ViewProps) => <View {...rest} style={[{ flex: 1, minWidth: 0 }, style]} />;

export function Card({ tint, style, ...rest }: ViewProps & { tint?: string }) {
  return <View {...rest} style={[s.card, tint ? { backgroundColor: tint } : null, style]} />;
}

export function Item({ left, title, note, right, onPress, label }: {
  left?: ReactNode;
  title: string;
  note?: string;
  right?: ReactNode;
  onPress?: () => void;
  label?: string;
}) {
  const body = (
    <>
      {left}
      <Fill>
        <Text v="strong">{title}</Text>
        {note ? <Text v="note">{note}</Text> : null}
      </Fill>
      {right}
    </>
  );
  if (!onPress) return <View style={s.item}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.item, pressed && s.pressed]}>
      {body}
    </Pressable>
  );
}

export function Avatar({ name, size = 44, dark, photo }: { name: string; size?: number; dark?: boolean; photo?: string }) {
  if (photo) return <Image accessible={false} source={{ uri: photo }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  const tints = ['#e3f5a0', '#ffd2c2', '#cfe3ff', '#f1d9ff', '#ffe08a', '#c8f0e0'];
  const hash = [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return (
    <View
      accessible={false}
      style={[s.center, { width: size, height: size, borderRadius: size / 2, backgroundColor: dark ? color.ink : tints[hash % tints.length] }]}>
      <Text style={{ fontFamily: font.bold, fontSize: size / 3, lineHeight: size / 2 }} tint={dark ? color.lime : color.ink}>{initials(name)}</Text>
    </View>
  );
}

export function Badge({ icon: Icon, tint = color.bg, ink = color.ink, size = 44 }: { icon: LucideIcon; tint?: string; ink?: string; size?: number }) {
  return (
    <View style={[s.center, { width: size, height: size, borderRadius: size / 2, backgroundColor: tint }]}>
      <Icon size={size * 0.45} color={ink} />
    </View>
  );
}

const TONES = {
  lime: [color.limeSoft, color.limeInk],
  done: [color.ink, '#ffffff'],
  wait: [color.amberSoft, color.amber],
  bad: [color.redSoft, color.red],
  mute: [color.chip, color.mute],
} as const;

export function Tag({ children, tone = 'lime' }: { children: string; tone?: keyof typeof TONES }) {
  return (
    <View style={[s.tag, { backgroundColor: TONES[tone][0] }]}>
      <Text style={{ fontFamily: font.semibold, fontSize: 12, lineHeight: 16 }} tint={TONES[tone][1]}>{children}</Text>
    </View>
  );
}

// ---------- управление ----------

export function Button({ title, onPress, icon: Icon, kind = 'dark', small, busy, disabled, style }: {
  title: string;
  onPress: () => void;
  icon?: LucideIcon;
  kind?: 'dark' | 'lime' | 'soft' | 'danger';
  small?: boolean;
  busy?: boolean;
  disabled?: boolean;
  style?: ViewProps['style'];
}) {
  const [bg, ink] = {
    dark: [color.ink, '#ffffff'],
    lime: [color.lime, color.ink],
    soft: [color.chip, color.ink],
    danger: [color.redSoft, color.red],
  }[kind];
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [s.button, small && s.buttonSmall, { backgroundColor: bg }, pressed && s.pressed, disabled && { opacity: 0.45 }, style]}>
      {busy ? <ActivityIndicator color={ink} /> : (
        <>
          {Icon ? <Icon size={small ? 17 : 20} color={ink} /> : null}
          <Text style={{ fontFamily: font.semibold, fontSize: small ? 14 : 16 }} tint={ink} numberOfLines={1}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon: Icon, label, onPress, tint = color.card, ink = color.ink, count, disabled }: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  tint?: string;
  ink?: string;
  count?: number;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count ? `${label}: ${count}` : label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.iconButton, { backgroundColor: tint }, pressed && s.pressed, disabled && { opacity: 0.45 }]}>
      <Icon size={20} color={ink} />
      {count ? <View style={s.count}><Text style={s.countText}>{count}</Text></View> : null}
    </Pressable>
  );
}

export function Field({ label, error, hint, style, ...input }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text v="note">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#8b8f84"
        {...input}
        style={[s.input, input.multiline && s.multiline, error ? { borderColor: color.red } : null, style]}
      />
      {error ? <Text v="note" tint={color.red}>{error}</Text> : hint ? <Text v="note">{hint}</Text> : null}
    </View>
  );
}

export function SearchField({ value, onChangeText, placeholder }: { value: string; onChangeText: (t: string) => void; placeholder: string }) {
  return (
    <View style={s.search}>
      <Search size={18} color={color.mute} />
      <TextInput
        accessibilityLabel={placeholder}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={color.mute}
        autoCorrect={false}
        style={s.searchInput}
      />
    </View>
  );
}

/** Выбор одного или нескольких вариантов. */
export function Chips<T extends string>({ options, selected, onToggle, tint = color.bg, scroll }: {
  options: readonly (readonly [T, string])[];
  selected: readonly T[];
  onToggle: (key: T) => void;
  tint?: string;
  scroll?: boolean;
}) {
  const items = options.map(([key, label]) => {
    const on = selected.includes(key);
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        aria-pressed={on}
        onPress={() => onToggle(key)}
        style={[s.chip, { backgroundColor: on ? color.ink : tint }]}>
        <Text style={{ fontFamily: font.medium, fontSize: 14 }} tint={on ? '#ffffff' : color.ink}>{label}</Text>
      </Pressable>
    );
  });
  if (!scroll) return <View style={s.chips}>{items}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll} contentContainerStyle={s.chipScrollContent}>
      {items}
    </ScrollView>
  );
}

export function Segments<T extends string>({ options, value, onChange }: {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <View style={s.segments} accessibilityRole="tablist">
      {options.map(([key, label]) => (
        <Pressable
          key={key}
          accessibilityRole="tab"
          accessibilityState={{ selected: key === value }}
          onPress={() => onChange(key)}
          style={[s.segment, key === value && { backgroundColor: color.card }]}>
          <Text style={{ fontFamily: key === value ? font.semibold : font.medium, fontSize: 14 }} numberOfLines={1}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Sheet({ open, onClose, title, note, children }: PropsWithChildren<{ open: boolean; onClose: () => void; title: string; note?: string }>) {
  const inset = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable accessibilityLabel="Закрыть" style={s.backdrop} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.grip} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, padding: 18, paddingBottom: inset.bottom + 24 }}>
            <View>
              <Text v="title" style={{ fontSize: 22, lineHeight: 28 }}>{title}</Text>
              {note ? <Text v="note">{note}</Text> : null}
            </View>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------- состояния ----------

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <View accessibilityLiveRegion="polite" role="alert" style={[s.card, { backgroundColor: color.redSoft }]}>
      <Text tint={color.red}>{errorText(error)}</Text>
    </View>
  );
}

export function Empty({ children }: { children: string }) {
  return <Card style={{ paddingVertical: 28 }}><Text v="note" style={{ textAlign: 'center', fontSize: 14 }}>{children}</Text></Card>;
}

/** Загрузка, ошибка с повтором или содержимое. */
export function Loaded<T>({ query, children }: {
  query: { data: T | undefined; error: unknown; refetch: () => unknown };
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (!query.error) return <ActivityIndicator style={{ marginVertical: 32 }} color={color.ink} />;
  return (
    <>
      <ErrorNote error={query.error} />
      <Button small kind="soft" title="Повторить" onPress={() => query.refetch()} />
    </>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  content: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 18, gap: 12, flexGrow: 1 },
  footer: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 10, gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16 },
  headerRight: { minWidth: 44, alignItems: 'flex-end' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  center: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  card: { backgroundColor: color.card, borderRadius: 26, padding: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: color.card, borderRadius: 22, padding: 12, minHeight: 64 },
  tag: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4, flexShrink: 0 },
  pressed: { opacity: 0.7 },
  button: { height: 54, borderRadius: 30, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonSmall: { height: 44 },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: -3, right: -3, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 5, backgroundColor: '#c93a21', alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#ffffff', fontFamily: font.semibold, fontSize: 11, lineHeight: 14 },
  input: { minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: 'transparent', backgroundColor: color.bg, paddingHorizontal: 14, fontFamily: font.regular, fontSize: 16, color: color.ink },
  multiline: { minHeight: 96, paddingTop: 13, paddingBottom: 13, textAlignVertical: 'top' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 16, backgroundColor: color.card, paddingHorizontal: 14 },
  searchInput: { flex: 1, minWidth: 0, height: 48, fontFamily: font.regular, fontSize: 16, color: color.ink, outlineWidth: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 40, borderRadius: 20, paddingHorizontal: 14, justifyContent: 'center' },
  chipScroll: { marginHorizontal: -18, flexGrow: 0 },
  chipScrollContent: { gap: 6, paddingHorizontal: 18 },
  segments: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 30, backgroundColor: color.line },
  segment: { flex: 1, height: 40, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8,9,8,0.4)' },
  sheet: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', maxHeight: '88%', backgroundColor: color.card, borderTopLeftRadius: 32, borderTopRightRadius: 32 },
  grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#dcded5', marginTop: 8 },
});
