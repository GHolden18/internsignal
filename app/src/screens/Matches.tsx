import Slider from '@react-native-community/slider';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import { Button, Card, Chip, Hero, Say } from '../components/ui';
import { grade, hill, STRONG, status } from '../lib/rules';
import { useStore } from '../lib/store';
import type { Mark, Match, Me, Reason } from '../lib/types';
import { c, f, type } from '../theme';

const REASONS: [Reason, string][] = [['work', 'Wrong kind of work'], ['place', 'Wrong place'], ['level', 'Asks for too much'], ['company', 'Not this company']];
type Show = 'all' | 'mine' | Mark;

export default function Matches({ openProfile, openRoles }: { openProfile: () => void; openRoles: () => void }) {
  const { me, error, refresh, mark } = useStore();
  const [show, setShow] = useState<Show>('all');
  const [pulling, setPulling] = useState(false);
  const [passed, setPassed] = useState<string[]>([]); // "Not for me" on this visit: kept as a strip, to undo or explain
  const [bad, setBad] = useState('');
  if (!me) return <Waiting error={error} retry={refresh} />;

  const put = async (m: Match, k: Mark | null, why: Reason | null = null) => {
    setBad('');
    if (k === 'hidden') setPassed((p) => (p.includes(m.id) ? p : [...p, m.id]));
    try { await mark(m.id, k, why); } catch (e) { setBad((e as Error).message); }
  };
  const seen = (m: Match) => m.mark !== 'hidden' || passed.includes(m.id);
  const list = me.matches.filter((m) => (show === 'all' ? seen(m) : show === 'mine' ? m.score >= me.min_score && seen(m) : m.mark === show));
  const chips: [Show, string][] = [['all', 'All'], ['mine', `${me.min_score} and up`], ['saved', 'Saved'], ['applied', 'Applied'], ['hidden', 'Not for me']];
  const name = me.profile.name.split(' ')[0];

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 28 }}
      refreshControl={<RefreshControl refreshing={pulling} tintColor={c.accent} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
      <Hero title={name ? `Hi, ${name}.` : 'Welcome.'} sub={status(me)} />
      <View style={s.page}>
        <Say bad text={bad || error} />
        {me.plan && me.ready ? <Score me={me} /> : null}
        {me.matches.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {chips.map(([k, t]) => <Chip key={k} role="radio" title={t} on={show === k} onPress={() => setShow(k)} />)}
          </ScrollView>
        ) : null}
        {list.map((m) => (m.mark === 'hidden' ? <Passed key={m.id} m={m} put={put} /> : <Role key={m.id} m={m} put={put} />))}
        {!list.length && me.plan ? (
          <Card style={{ gap: 12 }}>
            <Text style={type.h2}>{me.working ? 'Finding your matches' : !me.ready ? 'Tell us what you want' : show !== 'all' ? 'Nothing here yet' : 'No good fits open right now'}</Text>
            {me.working || (me.ready && show !== 'all') ? null : <Button title="Go to my profile" onPress={openProfile} />}
          </Card>
        ) : null}
        {!me.plan ? (
          <Card style={{ gap: 12 }}>
            <Text style={type.h2}>Every open role is still here</Text>
            <Button title={`Browse ${me.roles.toLocaleString('en-US')} open roles`} onPress={openRoles} />
          </Card>
        ) : null}
        {list.length ? <Text style={type.small}>Scores come from AI. It can miss things, so read the posting before you apply.</Text> : null}
      </View>
    </ScrollView>
  );
}

/** Before the account has loaded: a spinner line, or what went wrong. */
export function Waiting({ error, retry }: { error: string; retry: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Hero title={error ? 'No connection.' : 'One second.'} sub={error || 'Loading your account.'} />
      {error ? <View style={s.page}><Button title="Try again" busy={busy} onPress={async () => { setBusy(true); await retry(); setBusy(false); }} /></View> : null}
    </View>
  );
}

function Score({ me }: { me: Me }) {
  const { setMin } = useStore();
  const [n, setN] = useState(me.min_score);
  const [bad, setBad] = useState('');
  const live = me.matches.filter((m) => m.mark !== 'hidden' && !m.closed).map((m) => m.score);
  const fits = live.filter((x) => x >= n).length, best = Math.max(0, ...live), d = hill(live);
  const save = async (v: number) => { if (v === me.min_score) return; setBad(''); try { await setMin(v); } catch (e) { setN(me.min_score); setBad((e as Error).message); } };
  return (
    <Card>
      <Text style={type.h3}>Email me at <Text style={{ color: c.accent }}>{n}</Text> or higher</Text>
      <Text style={[type.small, { marginTop: 4 }]}>{!me.ping ? 'Alert emails are off.' : fits ? `${fits} of your ${live.length} matches today` : best < 50 ? 'No matches yet' : `None yet. Your best is ${best}.`}</Text>
      {best >= 50 ? (
        <Svg width="100%" height={72} viewBox="0 0 450 84" preserveAspectRatio="none" style={{ marginTop: 8, marginBottom: -20 }}>
          <Defs><ClipPath id="on"><Rect x={(n - 50) * 10} y={0} width={450} height={84} /></ClipPath></Defs>
          <Path d={d} fill="#dbe3ed" /><G clipPath="url(#on)"><Path d={d} fill={c.accent} /></G>
        </Svg>
      ) : null}
      <Slider style={{ height: 44 }} minimumValue={50} maximumValue={95} step={5} value={n} onValueChange={setN} onSlidingComplete={save}
        minimumTrackTintColor="#dbe3ed" maximumTrackTintColor={c.accent} thumbTintColor={c.accent} accessibilityLabel="Alert score" />
      <Say bad text={bad} />
    </Card>
  );
}

function Role({ m, put }: { m: Match; put: (m: Match, k: Mark | null) => void }) {
  const strong = m.score >= STRONG;
  return (
    <Card style={strong ? { borderColor: c.tintEdge } : undefined}>
      <View style={s.top}>
        <View style={{ flex: 1 }}>
          <Text style={type.h3}>{m.title}</Text>
          <Text style={[type.small, { marginTop: 4 }]}>{[m.company, m.location || 'Location not listed', m.pay, m.closed ? 'Closed' : ''].filter(Boolean).join(' · ')}</Text>
        </View>
        <View accessible accessibilityLabel={`Score ${m.score}, ${grade(m.score)}`} style={{ alignItems: 'flex-end' }}>
          <Text style={[s.num, strong && { color: c.accent }]}>{m.score}</Text>
          <Text style={[s.grade, strong && { color: c.accent }]}>{grade(m.score)}</Text>
        </View>
      </View>
      <View style={{ gap: 6, marginTop: 14 }}>
        {m.why.map((w, i) => <Line key={`y${i}`} sign="✓" color={c.good} text={w} />)}
        {m.watch.map((w, i) => <Line key={`w${i}`} sign="!" color={c.warn} text={w} />)}
      </View>
      {m.fix && !m.closed && m.mark !== 'applied' ? (
        <View style={s.fix}><Text style={type.label}>Fix this before you apply</Text><Text style={[type.body, { fontSize: 15, marginTop: 2 }]}>{m.fix}</Text></View>
      ) : null}
      <View style={{ gap: 8, marginTop: 16 }}>
        {!m.closed && m.url.startsWith('https:') ? <Button title="See the posting" label={`See the posting: ${m.title}`} onPress={() => { WebBrowser.openBrowserAsync(m.url).catch(() => {}); }} /> : null}
        <View style={s.acts}>
          <Button small look="line" title="Save" label={`Save: ${m.title}`} on={m.mark === 'saved'} onPress={() => put(m, m.mark === 'saved' ? null : 'saved')} />
          <Button small look="line" title="I applied" label={`I applied: ${m.title}`} on={m.mark === 'applied'} onPress={() => put(m, m.mark === 'applied' ? null : 'applied')} />
          <Button small look="line" title="Not for me" label={`Not for me: ${m.title}`} onPress={() => put(m, 'hidden')} />
        </View>
      </View>
    </Card>
  );
}
const Line = ({ sign, color, text }: { sign: string; color: string; text: string }) => (
  <View style={{ flexDirection: 'row', gap: 8 }}><Text style={{ fontFamily: f.bold, fontSize: 15, lineHeight: 22, width: 14, color }} aria-hidden>{sign}</Text>
    <Text style={[type.body, { flex: 1, fontSize: 15, lineHeight: 22 }, sign === '!' && { color }]}>{text}</Text></View>
);

function Passed({ m, put }: { m: Match; put: (m: Match, k: Mark | null, why?: Reason | null) => void }) {
  return (
    <Card style={{ gap: 10 }}>
      <Text style={[type.body, { fontSize: 15 }]}><Text style={{ fontFamily: f.bold }}>Not for you:</Text> {m.title}, {m.company}. {m.reason ? '' : 'What was off?'}</Text>
      <View style={s.acts}>
        {REASONS.map(([k, t]) => <Button key={k} small look="line" title={t} on={m.reason === k} onPress={() => put(m, 'hidden', m.reason === k ? null : k)} />)}
        <Button small look="text" title="Undo" label={`Undo: ${m.title}`} onPress={() => put(m, null)} />
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 14 },
  top: { flexDirection: 'row', gap: 14 },
  num: { fontFamily: f.head, fontSize: 38, lineHeight: 40, letterSpacing: -1.4, color: c.muted },
  grade: { fontFamily: f.bold, fontSize: 13, color: c.muted },
  fix: { marginTop: 14, padding: 13, borderRadius: 10, backgroundColor: c.tint },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
