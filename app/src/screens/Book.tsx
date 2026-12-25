import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { Blocks } from '../components/Html';
import Reach from '../components/Reach';
import { Button, Say, Scene, Section } from '../components/ui';
import { freeBook } from '../lib/api';
import { type Chapter, chapters } from '../lib/html';
import { type Trip, useNav } from '../lib/nav';
import { GOOD, mine } from '../lib/rules';
import { useStore } from '../lib/store';
import type { FreeBook } from '../lib/types';
import { c, f, type } from '../theme';

/** The Internship Playbook. The server decides who gets all of it; everyone gets the free chapter, from the public page. */
export default function Book({ trip }: { trip?: Trip }) {
  const { phase, me, api } = useStore();
  const { go } = useNav();
  const [full, setFull] = useState<Chapter[] | null>(null);
  const [free, setFree] = useState<FreeBook | null>(null);
  const [open, setOpen] = useState<string[]>([]);
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  const [want, setWant] = useState('');
  const scroll = useRef<ScrollViewInstance>(null), tops = useRef<Record<string, number>>({}), listTop = useRef(0);
  const plan = !!me?.plan;

  const load = useCallback(async () => {
    setBusy(true); setBad('');
    try {
      const d = phase === 'in' ? await api<{ html?: string; locked?: boolean }>({ action: 'book' }) : { locked: true };
      if ('html' in d && d.html) { setFull(chapters(d.html)); setFree(null); } else { setFree(await freeBook()); setFull(null); }
    } catch (e) { setBad((e as Error).message); }
    setBusy(false);
  }, [phase, api]);
  useEffect(() => { load(); }, [load, plan]); // again when a plan starts or ends
  useEffect(() => { if (trip?.chapter) setWant(trip.chapter); }, [trip]);

  const list = useMemo(() => full ?? (free ? chapters(free.html) : []), [full, free]);
  useEffect(() => { if (free && list[0]) setOpen([list[0].id]); }, [free, list]);
  // Open the chapter they came for, once it's here, then go to it.
  useEffect(() => {
    if (!want || !list.length) return;
    if (list.some((x) => x.id === want)) setOpen((o) => [...new Set([...o, want])]);
    const t = setTimeout(() => { scroll.current?.scrollTo({ y: Math.max(0, listTop.current + (tops.current[want] ?? 0) - 12), animated: true }); setWant(''); }, 250);
    return () => clearTimeout(t);
  }, [want, list]);

  const ways = useMemo(() => ({ open: setWant, fill: (s: string) => (me ? mine(s, me.profile) : s) }), [me]);
  const best = me?.plan ? me.matches.filter((m) => m.score >= GOOD && !m.closed && m.mark !== 'hidden').slice(0, 6) : [];

  return (
    <ScrollView ref={scroll} style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Scene warm title="Playbook" sub="How to find the right people, what to say, and how to follow up." art="hero-playbook" />
      <View style={{ padding: 16, gap: 16 }}>
        {best.length ? (
          <Section art="t-note" title="Messages for your matches" text="Send them yourself, to someone who works there.">
            <View style={{ gap: 10 }}>{best.map((m) => <Reach key={m.id} m={m} named />)}</View>
          </Section>
        ) : null}
        {!list.length && !bad ? <ActivityIndicator color={c.accent} accessibilityLabel="Opening the playbook" style={{ margin: 24 }} /> : null}
        <Say bad text={bad} />
        {bad ? <Button look="line" title="Try again" busy={busy} onPress={load} /> : null}
        {full && me ? <Text style={type.small}>{me.profile.major || me.profile.school ? 'Your school, major and year are filled in on the message templates.' : "Add your school and major to your profile, and we'll fill in the templates."}</Text> : null}
        <View style={{ gap: 10 }} onLayout={(e) => { listTop.current = e.nativeEvent.layout.y; }}>
          {list.map((x) => {
            const on = open.includes(x.id);
            return (
              <View key={x.id} style={s.chap} onLayout={(e) => { tops.current[x.id] = e.nativeEvent.layout.y; }}>
                <Pressable accessibilityRole="button" accessibilityLabel={x.title} accessibilityState={{ expanded: on }} style={s.head} onPress={() => setOpen((o) => (on ? o.filter((y) => y !== x.id) : [...o, x.id]))}>
                  <Text style={[type.h3, { flex: 1 }]}>{x.title}</Text><Text style={s.sign}>{on ? '−' : '+'}</Text>
                </Pressable>
                {on ? <View style={{ paddingHorizontal: 16, paddingBottom: 20 }}><Blocks kids={x.body} w={ways} /></View> : null}
              </View>
            );
          })}
        </View>
        {free ? (
          <View style={s.rest}>
            <Text style={[type.h2, { color: '#fff' }]} accessibilityRole="header">You have a list. Now what do you send?</Text>
            <Text style={[type.body, { color: '#fff' }]}>{phase === 'in' ? 'These chapters open when this email has a plan.' : 'The other chapters come with an account. Log in to read them.'}</Text>
            {phase === 'in' ? null : <Button look="sun" title="Log in" onPress={() => go('profile')} />}
            {free.others.map((o) => <View key={o.title} style={s.other}><Text style={[type.h3, { color: '#fff' }]}>{o.title}</Text><Text style={[type.body, { color: c.sky }]}>{o.line}</Text></View>)}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  chap: { borderWidth: 2, borderColor: c.line, borderRadius: 16 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 60 },
  sign: { fontFamily: f.bold, fontSize: 26, lineHeight: 28, color: c.accent },
  rest: { backgroundColor: c.room, borderRadius: 22, padding: 20, gap: 14 },
  other: { borderTopWidth: 1, borderTopColor: '#ffffff40', paddingTop: 12, gap: 2 },
});
