import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { InterTight_700Bold } from '@expo-google-fonts/inter-tight/700Bold';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { StoreProvider, useStore } from './src/lib/store';
import AccountScreen from './src/screens/AccountScreen';
import Login from './src/screens/Login';
import Matches from './src/screens/Matches';
import Openings from './src/screens/Openings';
import ProfileScreen from './src/screens/ProfileScreen';
import { c, f } from './src/theme';

type Tab = 'matches' | 'roles' | 'profile' | 'account';
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'matches', label: 'Matches', icon: 'M5 19h.01M5 12a7 7 0 0 1 7 7M5 5a14 14 0 0 1 14 14' },
  { key: 'roles', label: 'Open roles', icon: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01' },
  { key: 'profile', label: 'Profile', icon: 'M6 3h9l4 4v14H6zM9.5 12h6M9.5 16h6' },
  { key: 'account', label: 'Account', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0' },
];
const WHY: Record<Exclude<Tab, 'roles'>, string> = {
  matches: 'See the roles that fit you.', profile: "Tell us what you're looking for.", account: 'Manage your plan and account.',
};

function Shell() {
  const { phase } = useStore();
  const [tab, setTab] = useState<Tab>('matches');
  const [opened, setOpened] = useState<Tab[]>([]); // these two load on first visit, then keep their search and unsaved edits
  const go = (t: Tab) => { setOpened((o) => (o.includes(t) ? o : [...o, t])); setTab(t); };
  const kept = (t: Tab) => ({ flex: 1, display: tab === t ? 'flex' : 'none' }) as const;
  if (phase === 'starting') return <View style={{ flex: 1, backgroundColor: c.night }} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1 }}>
        {opened.includes('roles') ? <View style={kept('roles')}><Openings /></View> : null}
        {phase === 'in' && opened.includes('profile') ? <View style={kept('profile')}><ProfileScreen done={() => go('matches')} /></View> : null}
        {tab === 'roles' ? null : phase === 'out' ? <Login why={WHY[tab]} />
          : tab === 'matches' ? <Matches openProfile={() => go('profile')} openRoles={() => go('roles')} />
          : tab === 'account' ? <AccountScreen /> : null}
      </View>
      <SafeAreaView edges={['bottom']} style={s.bar} accessibilityRole="tablist">
        {TABS.map((t) => (
          <Pressable key={t.key} style={s.tab} onPress={() => go(t.key)} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: tab === t.key }}>
            <Svg width={24} height={24} viewBox="0 0 24 24"><Path d={t.icon} fill="none" stroke={tab === t.key ? c.accent : c.soft} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
            <Text style={[s.tabText, tab === t.key && { color: c.accent }]} maxFontSizeMultiplier={1.3}>{t.label}</Text>
          </Pressable>
        ))}
      </SafeAreaView>
    </View>
  );
}

export default function App() {
  const [ready, failed] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, InterTight_700Bold });
  if (!ready && !failed) return <View style={{ flex: 1, backgroundColor: c.night }} />;
  return <SafeAreaProvider><StoreProvider><StatusBar style="light" /><Shell /></StoreProvider></SafeAreaProvider>;
}
const s = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: c.line, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 3, minHeight: 48 },
  tabText: { fontFamily: f.bold, fontSize: 11.5, color: c.soft },
});
