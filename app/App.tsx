import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { InterTight_800ExtraBold } from '@expo-google-fonts/inter-tight/800ExtraBold';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useConsent } from './src/components/Consent';
import { Top } from './src/components/ui';
import { Nav, type Tab, type Trip } from './src/lib/nav';
import { StoreProvider, useStore } from './src/lib/store';
import AccountScreen from './src/screens/AccountScreen';
import Book from './src/screens/Book';
import Login from './src/screens/Login';
import Matches from './src/screens/Matches';
import Openings from './src/screens/Openings';
import ProfileScreen from './src/screens/ProfileScreen';
import SkillsScreen from './src/screens/SkillsScreen';
import { c, f } from './src/theme';

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'matches', label: 'Matches', icon: 'M5 19h.01M5 12a7 7 0 0 1 7 7M5 5a14 14 0 0 1 14 14' },
  { key: 'roles', label: 'Open roles', icon: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01' },
  { key: 'skills', label: 'Skills', icon: 'M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5' },
  { key: 'book', label: 'Playbook', icon: 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14' },
  { key: 'profile', label: 'Profile', icon: 'M6 3h9l4 4v14H6zM9.5 12h6M9.5 16h6' },
];

function Shell() {
  const { phase, skills } = useStore();
  const [tab, setTab] = useState<Tab>('matches');
  const [opened, setOpened] = useState<Tab[]>([]); // these load on first visit, then keep their search, place and unsaved edits
  const [trip, setTrip] = useState<{ to: Tab } & Trip>({ to: 'matches', n: 0 });
  const [calling, setCalling] = useState(false);
  const { agreed, sheet } = useConsent();
  const count = useRef(0);
  const go = useCallback((t: Tab, more?: Omit<Trip, 'n'>) => { setOpened((o) => (o.includes(t) ? o : [...o, t])); if (more) setTrip({ to: t, n: ++count.current, ...more }); setTab(t); }, []);
  const nav = useMemo(() => ({ go, agreed, setCalling }), [go, agreed]);
  useEffect(() => { if (phase === 'out') setOpened((o) => o.filter((t) => t === 'roles')); }, [phase]); // nothing of theirs stays behind
  useEffect(() => { if (!skills && tab === 'skills') setTab('matches'); }, [skills, tab]);
  if (phase === 'starting') return <View style={{ flex: 1, backgroundColor: c.room }} />;
  const at = (t: Tab) => (trip.to === t ? trip : undefined);
  const kept = (t: Tab) => ({ flex: 1, display: tab === t ? 'flex' : 'none' }) as const;
  const inside = phase === 'in';
  return (
    <Nav.Provider value={nav}>
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Top plain={!inside || calling} />
        <View style={{ flex: 1 }}>
          {opened.includes('roles') ? <View style={kept('roles')}><Openings /></View> : null}
          {opened.includes('book') ? <View style={kept('book')}><Book key={phase} trip={at('book')} /></View> : null}
          {inside && opened.includes('profile') ? <View style={kept('profile')}><ProfileScreen trip={at('profile')} /></View> : null}
          {inside && skills && opened.includes('skills') ? <View style={kept('skills')}><SkillsScreen trip={at('skills')} /></View> : null}
          {tab === 'matches' ? (inside ? <Matches /> : <Login home />) : tab === 'account' && inside ? <AccountScreen /> : !inside && (tab === 'profile' || tab === 'account') ? <Login /> : null}
        </View>
        {calling ? null : (
          <SafeAreaView edges={['bottom']} style={s.bar} accessibilityRole="tablist">
            {TABS.filter((t) => t.key !== 'skills' || (inside && skills)).map((t) => (
              <Pressable key={t.key} style={s.tab} onPress={() => go(t.key)} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: tab === t.key }}>
                <Svg width={24} height={24} viewBox="0 0 24 24"><Path d={t.icon} fill="none" stroke={tab === t.key ? c.accent : c.soft} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
                <Text style={[s.tabText, tab === t.key && { color: c.accent, fontFamily: f.heavy }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{t.label}</Text>
              </Pressable>
            ))}
          </SafeAreaView>
        )}
        {sheet}
      </View>
    </Nav.Provider>
  );
}

export default function App() {
  const [ready, failed] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, InterTight_800ExtraBold });
  if (!ready && !failed) return <View style={{ flex: 1, backgroundColor: c.room }} />;
  return <SafeAreaProvider><StoreProvider><StatusBar style="dark" /><Shell /></StoreProvider></SafeAreaProvider>;
}
const s = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 2, borderTopColor: c.line, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 3, minHeight: 48 },
  tabText: { fontFamily: f.bold, fontSize: 11.5, color: c.soft },
});
