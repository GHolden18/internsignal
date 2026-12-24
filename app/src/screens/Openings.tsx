import * as WebBrowser from 'expo-web-browser';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Chip, Hero } from '../components/ui';
import { openRoles } from '../lib/api';
import { FIELD_GROUPS, FIELDS } from '../lib/fields';
import { ago } from '../lib/rules';
import type { Job } from '../lib/types';
import { c, f, type } from '../theme';

const ORDER = FIELD_GROUPS.flatMap(([, ks]) => ks);

/** Every open role. Free and open to everyone, like the homepage: no login. */
export default function Openings() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [field, setField] = useState('');
  const words = useDeferredValue(text);
  const load = useCallback(async () => {
    setBusy(true);
    try { setJobs(await openRoles()); setError(''); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const list = useMemo(() => {
    const w = words.toLowerCase().split(/\s+/).filter(Boolean);
    return (jobs ?? []).filter((j) => (!field || j.fields.includes(field)) && w.every((x) => `${j.title} ${j.company} ${j.location}`.toLowerCase().includes(x)));
  }, [jobs, words, field]);

  return (
    <FlatList data={list} keyExtractor={(j, i) => `${j.id}#${i}`} style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 28 }}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={12} windowSize={7} refreshing={busy && !!jobs} onRefresh={load}
      ListHeaderComponent={
        <>
          <Hero title="Open roles" sub={error || (!jobs ? 'Loading.' : `${list.length.toLocaleString('en-US')} open right now, newest first.`)}>
            <TextInput style={s.search} value={text} onChangeText={setText} placeholder="Company, title or place" placeholderTextColor="#93a4bd" accessibilityLabel="Search open roles" autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search" />
          </Hero>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 16 }}>
            <Chip role="radio" title="All fields" on={!field} onPress={() => setField('')} />
            {ORDER.map((k) => <Chip key={k} role="radio" title={FIELDS[k]} on={field === k} onPress={() => setField(field === k ? '' : k)} />)}
          </ScrollView>
          {error && !jobs ? <View style={{ paddingHorizontal: 16 }}><Button title="Try again" busy={busy} onPress={load} /></View> : null}
        </>
      }
      ListEmptyComponent={jobs ? <Text style={[type.body, { padding: 20, textAlign: 'center', color: c.muted }]}>Nothing matches that.</Text> : undefined}
      renderItem={({ item: j }) => (
        <Pressable accessibilityRole="link" accessibilityLabel={`${j.title}, ${j.company}, ${j.location}`} style={({ pressed }) => [s.row, pressed && { backgroundColor: c.tint }]}
          onPress={() => { if (j.url.startsWith('https:')) WebBrowser.openBrowserAsync(j.url).catch(() => {}); }}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{j.title}</Text>
            <Text style={type.small}>{[j.company, j.location].filter(Boolean).join(' · ')}</Text>
          </View>
          <Text style={type.small}>{ago(j.first_seen)}</Text>
        </Pressable>
      )} />
  );
}
const s = StyleSheet.create({
  search: { marginTop: 18, minHeight: 48, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(238,242,248,.5)', backgroundColor: 'rgba(7,9,13,.55)', color: '#fff', paddingHorizontal: 14, fontFamily: f.body, fontSize: 16 },
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingVertical: 14, backgroundColor: c.card, borderBottomWidth: 1, borderBottomColor: c.line },
  title: { fontFamily: f.bold, fontSize: 16, lineHeight: 21, color: c.ink, marginBottom: 2 },
});
