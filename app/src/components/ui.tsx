import { useId, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { c, f, type } from '../theme';

export function Logo({ size = 24, color = c.onNight }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="8 1 55 55">
      <Path d="M20 24a20 20 0 0 1 20 20" fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" />
      <Path d="M20 8a36 36 0 0 1 36 36" fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" opacity={0.5} />
      <Circle cx={20} cy={44} r={8} fill={color} />
    </Svg>
  );
}

/** The website's dark header with the blue glow. */
export function Hero({ title, sub, children, fill }: { title: string; sub?: string; children?: ReactNode; fill?: boolean }) {
  const { top } = useSafeAreaInsets();
  const id = useId().replace(/\W/g, ''); // two headers can be mounted at once, and gradient ids are shared on the web
  return (
    <View style={[s.hero, { paddingTop: top + 14 }, fill && { flexGrow: 1 }]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`${id}a`} cx="88%" cy="10%" rx="75%" ry="80%"><Stop offset="0" stopColor="#3b82f6" stopOpacity={0.75} /><Stop offset="0.5" stopColor="#3b82f6" stopOpacity={0.22} /><Stop offset="1" stopColor="#3b82f6" stopOpacity={0} /></RadialGradient>
          <RadialGradient id={`${id}b`} cx="5%" cy="112%" rx="60%" ry="55%"><Stop offset="0" stopColor="#1e40af" stopOpacity={0.9} /><Stop offset="1" stopColor="#1e40af" stopOpacity={0} /></RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id}a)`} /><Rect width="100%" height="100%" fill={`url(#${id}b)`} />
      </Svg>
      <View style={s.brand}><Logo /><Text style={s.brandText}>InternSignal</Text></View>
      <Text style={type.hero} accessibilityRole="header">{title}</Text>
      {sub ? <Text style={s.heroSub} accessibilityLiveRegion="polite">{sub}</Text> : null}
      {children}
    </View>
  );
}

export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.card, style]}>{children}</View>;

type Look = 'blue' | 'line' | 'red' | 'text';
export function Button({ title, onPress, look = 'blue', busy, disabled, on, label, small }: {
  title: string; onPress: () => void; look?: Look; busy?: boolean; disabled?: boolean; on?: boolean; label?: string; small?: boolean;
}) {
  const color = look === 'blue' || look === 'red' ? '#fff' : look === 'text' ? c.accent : on ? '#0b3d91' : c.ink;
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button" accessibilityLabel={label ?? title}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy, ...(on === undefined ? {} : { selected: on }) }}
      style={({ pressed }) => [s.btn, small && s.btnSmall, s[look], on && s.on, (pressed || disabled || busy) && { opacity: 0.6 }]}>
      {busy ? <ActivityIndicator size="small" color={color} /> : null}
      <Text style={[s.btnText, { color }, look === 'text' && { textDecorationLine: 'underline', fontFamily: f.medium }]}>{title}</Text>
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

export function Field({ label, night, hint, ...p }: TextInputProps & { label: string; night?: boolean; hint?: string }) {
  return (
    <View style={{ gap: 7 }}>
      <Text style={[type.label, night && { color: c.onNight }]}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={night ? '#93a4bd' : '#6b7a90'} {...p}
        style={[s.input, night && s.inputNight, p.multiline && { minHeight: 110, textAlignVertical: 'top' }, p.style]} />
      {hint ? <Text style={type.small}>{hint}</Text> : null}
    </View>
  );
}

export const Say = ({ text, bad, night }: { text: string; bad?: boolean; night?: boolean }) =>
  text ? <Text accessibilityRole={bad ? 'alert' : undefined} accessibilityLiveRegion="polite" style={[type.label, { color: bad ? (night ? '#fecaca' : c.bad) : c.good }]}>{text}</Text> : null;

const s = StyleSheet.create({
  hero: { backgroundColor: c.night, paddingHorizontal: 20, paddingBottom: 24, overflow: 'hidden' },
  heroSub: { fontFamily: f.body, fontSize: 16, lineHeight: 23, color: '#dbe4f1', marginTop: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 24 },
  brandText: { fontFamily: f.head, fontSize: 18, color: c.onNight, letterSpacing: -0.3 },
  card: { backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 16, padding: 18 },
  btn: { minHeight: 48, borderRadius: 8, borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 18, paddingVertical: 11, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { minHeight: 44, paddingHorizontal: 13 },
  btnText: { fontFamily: f.bold, fontSize: 15, textAlign: 'center' },
  blue: { backgroundColor: c.accent }, red: { backgroundColor: c.bad }, line: { backgroundColor: '#fff', borderColor: c.edge }, text: { paddingHorizontal: 6 },
  on: { backgroundColor: '#dbe7fd', borderColor: c.tintEdge },
  chip: { minHeight: 42, borderRadius: 999, borderWidth: 1, borderColor: c.edge, backgroundColor: '#fff', paddingHorizontal: 15, justifyContent: 'center' },
  chipOn: { backgroundColor: c.accent, borderColor: c.accent },
  chipText: { fontFamily: f.medium, fontSize: 15, color: c.ink },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#94a3b8', borderRadius: 8, backgroundColor: '#fff', paddingHorizontal: 13, paddingVertical: 11, fontFamily: f.body, fontSize: 16, color: c.ink },
  inputNight: { backgroundColor: 'rgba(7,9,13,.55)', borderColor: 'rgba(238,242,248,.5)', color: '#fff' },
});
