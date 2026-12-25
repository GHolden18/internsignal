import * as WebBrowser from 'expo-web-browser';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ArtName } from '../art';
import { Button, Chip, Empty, Field, Scene, Stats } from '../components/ui';
import { openRoles } from '../lib/api';
import { FIELD_GROUPS, FIELDS } from '../lib/fields';
import { ago, isCoop, isIntern, term } from '../lib/rules';
import type { Openings as Data } from '../lib/types';
import { c, f, TAGS, type } from '../theme';

const ORDER = FIELD_GROUPS.flatMap(([, ks]) => ks);
/** The website's picture for that kind of work. */
const SCENES: [ArtName, string[]][] = [['wide-business', ['finance', 'business', 'marketing', 'sales', 'data']], ['wide-creative', ['design', 'media']], ['wide-science', ['science', 'health', 'environment', 'chemical', 'biomedical']], ['wide-people', ['people', 'law', 'education', 'hospitality']]];
const sceneOf = (k: string): ArtName => (!k ? 'wide-all' : SCENES.find(([, ks]) => ks.includes(k))?.[0] ?? 'wide-engineering');
const TERMS = ['Spring', 'Summer', 'Fall', 'Winter'];

/** Every open role. Free and open to everyone, like the homepage: no login. */
export default function Openings() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState('');
  const [field, setField] = useState('');
  const [kind, setKind] = useState<'' | 'intern' | 'coop'>('');
  const [when, setWhen] = useState('');
  const typed = useDeferredValue(words);
  const load = useCallback(async () => {
    setBusy(true);
    try { setData(await openRoles()); setError(''); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const all = data?.jobs;
  const week = useMemo(() => { const from = Date.now() - 7 * 864e5; return all?.filter((j) => Date.parse(j.first_seen) > from).length ?? 0; }, [all]);
  const list = useMemo(() => {
    const w = typed.toLowerCase().split(/\s+/).filter(Boolean);
    return (all ?? []).filter((j) => (!field || j.fields.includes(field)) && (!kind || (kind === 'coop' ? isCoop(j) : isIntern(j))) && (!when || term(j) === when)
      && w.every((x) => `${j.title} ${j.company} ${j.location}`.toLowerCase().includes(x)));
  }, [all, typed, field, kind, when]);
  const art = sceneOf(field);

  return (
    <FlatList data={list} keyExtractor={(j, i) => `${j.id}#${i}`} style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 28 }}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={10} windowSize={7} refreshing={busy && !!data} onRefresh={load}
      ListHeaderComponent={
        <View style={{ gap: 16, paddingBottom: 12 }}>
          <Scene warm={art === 'wide-creative'} title="Open roles" sub={error || (data ? `${list.length.toLocaleString('en-US')} open right now, newest first.` : 'Loading.')} art={art} />
          <View style={{ paddingHorizontal: 16, gap: 16 }}>
            {data ? <Stats list={[[data.jobs.length, 'Open roles'], [data.tracked, 'Companies tracked'], [week, 'Opened this week']]} /> : null}
            {error && !data ? <Button title="Try again" busy={busy} onPress={load} /> : null}
            <Field label="Search open roles" value={words} onChangeText={setWords} placeholder="Company, title or place" autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search" />
          </View>
          <Row>
            <Chip role="radio" title="All fields" on={!field} onPress={() => setField('')} />
            {ORDER.map((k) => <Chip key={k} role="radio" title={FIELDS[k]!} on={field === k} onPress={() => setField(field === k ? '' : k)} />)}
          </Row>
          <Row>
            <Chip title="Internships" on={kind === 'intern'} onPress={() => setKind(kind === 'intern' ? '' : 'intern')} />
            <Chip title="Co-ops" on={kind === 'coop'} onPress={() => setKind(kind === 'coop' ? '' : 'coop')} />
            {TERMS.map((t) => <Chip key={t} title={t} on={when === t} onPress={() => setWhen(when === t ? '' : t)} />)}
          </Row>
        </View>
      }
      ListEmptyComponent={data ? <View style={{ padding: 16 }}><Empty art="t-jobs" title="Nothing matches that" text="Try fewer words or another filter." /></View> : undefined}
      ListFooterComponent={list.length ? <Text style={[type.small, { padding: 20, textAlign: 'center' }]}>Not affiliated with any company listed. Listings come from each company’s public job board. Always check the posting before applying.</Text> : undefined}
      renderItem={({ item: j }) => {
        const fresh = Date.now() - Date.parse(j.first_seen) < 2 * 864e5;
        return (
          <Pressable accessibilityRole="link" accessibilityLabel={`${j.title}, ${j.company}, ${j.location}`} style={({ pressed }) => [s.row, pressed && { backgroundColor: c.tint }]}
            onPress={() => { if (j.url.startsWith('https:')) WebBrowser.openBrowserAsync(j.url).catch(() => {}); }}>
            <Text style={s.title}>{j.title}</Text>
            <View style={s.line}><Text style={[type.small, { flex: 1 }]}><Text style={s.co}>{j.company}</Text>{j.location ? `  ${j.location}` : ''}</Text>
              <Text style={[type.small, fresh && { color: c.good, fontFamily: f.heavy }]}>{ago(j.first_seen)}</Text></View>
            <View style={s.tags}>
              {isCoop(j) ? <Tag k="coop" text="Co-op" /> : null}{term(j) ? <Tag k="term" text={term(j)} /> : null}
              {j.fields.filter((x) => FIELDS[x]).map((x) => <Tag key={x} k={x} text={FIELDS[x]!} />)}
            </View>
          </Pressable>
        );
      }} />
  );
}
const Row = ({ children }: { children: React.ReactNode }) => <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>{children}</ScrollView>;
const Tag = ({ k, text }: { k: string; text: string }) => { const [bg, ink] = TAGS[k] ?? TAGS.term!; return <Text style={[s.tag, { backgroundColor: bg, color: ink }]}>{text}</Text>; };
const s = StyleSheet.create({
  row: { marginHorizontal: 16, paddingVertical: 16, gap: 6, borderTopWidth: 2, borderTopColor: c.line },
  title: { fontFamily: f.heavy, fontSize: 17, lineHeight: 23, color: c.ink },
  line: { flexDirection: 'row', gap: 12 }, co: { fontFamily: f.bold, color: c.ink },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  tag: { fontFamily: f.bold, fontSize: 12.5, lineHeight: 17, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
});
