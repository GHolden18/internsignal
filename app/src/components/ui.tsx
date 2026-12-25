import { memo, useId, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, SvgXml } from 'react-native-svg';
import { ART, type ArtName } from '../art';
import { useNav } from '../lib/nav';
import { c, f, type } from '../theme';

export function Logo({ size = 24, color = c.accent }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="8 1 55 55">
      <Path d="M20 24a20 20 0 0 1 20 20" fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" />
      <Path d="M20 8a36 36 0 0 1 36 36" fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" opacity={0.5} />
      <Circle cx={20} cy={44} r={8} fill={color} />
    </Svg>
  );
}

/** One of the website's drawings, or any other SVG text. For looks only: screen readers skip it. */
export const Drawing = memo(function Drawing({ xml, style }: { xml: string; style?: StyleProp<ViewStyle> }) {
  const id = useId().replace(/\W/g, ''); // clip ids are shared by the whole page on the web
  return (
    <View style={[{ overflow: 'hidden' }, style]} accessible={false} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none">
      <SvgXml xml={xml.replace(/ id="/g, ` id="${id}`).replace(/url\(#/g, `url(#${id}`)} width="100%" height="100%" />
    </View>
  );
});
export const Art = ({ name, style }: { name: ArtName; style?: StyleProp<ViewStyle> }) => <Drawing xml={ART[name]} style={style} />;
/** A small picture at its own shape. */
export const Pic = ({ name, width = 112, style }: { name: ArtName; width?: number; style?: StyleProp<ViewStyle> }) =>
  <Art name={name} style={[{ width, aspectRatio: 220 / 170, borderRadius: 16 }, style]} />;

/** The name at the top of every screen, and the way to the account. */
export function Top({ plain }: { plain?: boolean }) {
  const { top } = useSafeAreaInsets(), { go } = useNav();
  return (
    <View style={[s.top, { paddingTop: top + 6 }]}>
      <Logo /><Text style={s.brand}>InternSignal</Text>
      {plain ? null : <Button small look="text" title="Account" onPress={() => go('account')} />}
    </View>
  );
}

/** The website's rounded scene: words on top, the drawing under them. */
export function Scene({ title, sub, art, tall, warm, children }: { title: string; sub?: string; art?: ArtName; tall?: boolean; warm?: boolean; children?: ReactNode }) {
  const color = warm ? c.night : '#fff';
  return (
    <View style={[s.scene, warm && { backgroundColor: c.warm }, art === 'wide-quiet' && { backgroundColor: c.navy }]}>
      <View style={[s.say, !art && { paddingBottom: 28 }]}>
        <Text style={[type.hero, tall && { fontSize: 46, lineHeight: 46, letterSpacing: -2 }, { color, textAlign: 'center' }]} accessibilityRole="header">{title}</Text>
        {sub ? <Text style={[s.sub, { color }]} accessibilityLiveRegion="polite">{sub}</Text> : null}
        {children}
      </View>
      {art ? <Art name={art} style={{ height: tall ? 235 : 150 }} /> : null}
    </View>
  );
}

/** Pictures with a name under them, two to a row. */
export function Tiles({ list }: { list: { art: ArtName; name: string; line?: string; onPress?: () => void }[] }) {
  return (
    <View style={s.tiles}>
      {list.map((t) => {
        const inside = <><Pic name={t.art} width={undefined} style={{ width: '100%' }} /><Text style={s.tileName}>{t.name}</Text>{t.line ? <Text style={s.tileLine}>{t.line}</Text> : null}</>;
        return t.onPress
          ? <Pressable key={t.name} onPress={t.onPress} accessibilityRole="button" accessibilityLabel={`${t.name}. ${t.line ?? ''}`} style={({ pressed }) => [s.tile, pressed && { opacity: 0.6 }]}>{inside}</Pressable>
          : <View key={t.name} style={s.tile}>{inside}</View>;
      })}
    </View>
  );
}

export const Stats = ({ list }: { list: [number | string, string][] }) => (
  <View style={s.stats}>
    {list.map(([n, what]) => (
      <View key={what} accessible accessibilityLabel={`${n} ${what}`} style={[s.stat, list.length > 3 && { flexBasis: '45%' }]}>
        <Text style={s.statNum}>{typeof n === 'number' ? n.toLocaleString('en-US') : n}</Text><Text style={s.statWhat}>{what}</Text>
      </View>
    ))}
  </View>
);

export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.card, style]}>{children}</View>;
/** A card with the website's picture over its heading. */
export const Section = ({ art, title, text, children }: { art: ArtName; title: string; text?: string; children?: ReactNode }) => (
  <Card style={{ gap: 18 }}>
    <View style={{ gap: 6 }}>
      <Pic name={art} style={{ marginBottom: 8 }} />
      <Text style={type.h2} accessibilityRole="header">{title}</Text>
      {text ? <Text style={[type.body, { color: c.muted }]}>{text}</Text> : null}
    </View>
    {children}
  </Card>
);
/** Nothing here yet: picture, words and a way on, all centered. */
export const Empty = ({ art, title, text, children }: { art: ArtName; title: string; text?: string; children?: ReactNode }) => (
  <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 28 }}>
    <Pic name={art} width={200} />
    <Text style={[type.h2, { textAlign: 'center' }]}>{title}</Text>
    {text ? <Text style={[type.body, { color: c.muted, textAlign: 'center' }]}>{text}</Text> : null}
    {children}
  </Card>
);

type Look = 'sun' | 'blue' | 'line' | 'red' | 'text' | 'clear';
export function Button({ title, onPress, look = 'blue', busy, disabled, on, label, small, wide }: {
  title: string; onPress: () => void; look?: Look; busy?: boolean; disabled?: boolean; on?: boolean; label?: string; small?: boolean; wide?: boolean;
}) {
  const color = on ? c.onInk : { sun: c.night, blue: '#fff', red: '#fff', clear: '#fff', text: c.accent, line: c.ink }[look];
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button" accessibilityLabel={label ?? title}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy, ...(on === undefined ? {} : { selected: on }) }}
      style={({ pressed }) => [s.btn, small && s.btnSmall, s[look], on && s.on, wide && { alignSelf: 'stretch' }, (pressed || disabled || busy) && { opacity: 0.6 }]}>
      {busy ? <ActivityIndicator size="small" color={color} /> : null}
      <Text style={[s.btnText, small && { fontSize: 15 }, { color }, look === 'text' && { textDecorationLine: 'underline', fontFamily: f.bold }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ title, on, onPress, role = 'checkbox' }: { title: string; on: boolean; onPress: () => void; role?: 'checkbox' | 'radio' }) {
  return (
    <Pressable onPress={onPress} accessibilityRole={role} accessibilityState={{ checked: on }} hitSlop={2}
      style={({ pressed }) => [s.chip, on && s.chipOn, pressed && { opacity: 0.6 }]}>
      <Text style={[s.chipText, on && { color: '#fff' }]}>{title}</Text>
    </Pressable>
  );
}
/** One choice out of a few. */
export const Pick = <K extends string>({ label, list, value, set, clear }: { label: string; list: readonly (readonly [K, string])[]; value: string; set: (k: K | '') => void; clear?: boolean }) => (
  <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
    <Text style={type.label}>{label}</Text>
    <View style={s.chips}>{list.map(([k, t]) => <Chip key={k} role="radio" title={t} on={value === k} onPress={() => set(clear && value === k ? '' : k)} />)}</View>
  </View>
);

export function Field({ label, hint, side, over, ...p }: TextInputProps & { label: string; hint?: string; /** On the right of the label, like a count. */ side?: string; over?: boolean }) {
  return (
    <View style={{ gap: 7 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
        <Text style={[type.label, { flex: 1 }]}>{label}</Text>
        {side ? <Text style={[type.small, over && { color: c.bad, fontFamily: f.bold }]}>{side}</Text> : null}
      </View>
      <TextInput accessibilityLabel={label} placeholderTextColor="#5f6f86" {...p}
        style={[s.input, p.multiline && { minHeight: 110, textAlignVertical: 'top' }, p.style]} />
      {hint ? <Text style={type.small}>{hint}</Text> : null}
    </View>
  );
}

export const Say = ({ text, bad }: { text: string; bad?: boolean }) =>
  text ? <Text accessibilityRole={bad ? 'alert' : undefined} accessibilityLiveRegion="polite" style={[type.label, { color: bad ? c.bad : c.good }]}>{text}</Text> : null;

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingBottom: 6, minHeight: 56, backgroundColor: '#fff' },
  brand: { flex: 1, fontFamily: f.head, fontSize: 21, letterSpacing: -0.6, color: c.ink },
  scene: { marginHorizontal: 16, borderRadius: 22, overflow: 'hidden', backgroundColor: c.room },
  say: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: 18, alignItems: 'center', gap: 12 },
  sub: { fontFamily: f.medium, fontSize: 17, lineHeight: 25, textAlign: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14, rowGap: 24 },
  tile: { width: '47.5%', alignItems: 'center' },
  tileName: { fontFamily: f.head, fontSize: 19, lineHeight: 23, letterSpacing: -0.4, color: c.ink, textAlign: 'center', marginTop: 10 },
  tileLine: { fontFamily: f.body, fontSize: 15, lineHeight: 21, color: c.muted, textAlign: 'center', marginTop: 3 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingVertical: 4 }, stat: { flex: 1, alignItems: 'center' },
  statNum: { fontFamily: f.head, fontSize: 34, lineHeight: 38, letterSpacing: -1.4, color: c.accent },
  statWhat: { fontFamily: f.bold, fontSize: 14, lineHeight: 19, color: c.ink, textAlign: 'center' },
  card: { backgroundColor: c.card, borderWidth: 2, borderColor: c.line, borderRadius: 20, padding: 18 },
  btn: { minHeight: 52, borderRadius: 12, borderWidth: 2, borderColor: 'transparent', paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { minHeight: 44, paddingHorizontal: 13, paddingVertical: 9 },
  btnText: { fontFamily: f.heavy, fontSize: 16.5, textAlign: 'center', flexShrink: 1 },
  sun: { backgroundColor: c.sun }, blue: { backgroundColor: c.accent }, red: { backgroundColor: c.bad }, line: { backgroundColor: '#fff', borderColor: c.edge }, clear: { borderColor: '#fff' }, text: { paddingHorizontal: 6 },
  on: { backgroundColor: c.on, borderColor: c.tintEdge },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, maxWidth: '100%', paddingVertical: 7, borderRadius: 999, borderWidth: 2, borderColor: c.edge, backgroundColor: '#fff', paddingHorizontal: 15, justifyContent: 'center' },
  chipOn: { backgroundColor: c.accent, borderColor: c.accent },
  chipText: { fontFamily: f.bold, fontSize: 15, color: c.ink },
  input: { minHeight: 52, borderWidth: 2, borderColor: c.edge, borderRadius: 12, backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 11, fontFamily: f.body, fontSize: 16, color: c.ink },
});
