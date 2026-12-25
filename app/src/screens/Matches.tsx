import Slider from '@react-native-community/slider';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import Reach from '../components/Reach';
import { Button, Card, Chip, Empty, Say, Scene, Stats } from '../components/ui';
import { useNav } from '../lib/nav';
import { GOOD, grade, hill, learned, STRONG, status } from '../lib/rules';
import { useStore } from '../lib/store';
import type { Mark, Match, Me, Reason } from '../lib/types';
import { c, f, type } from '../theme';

const REASONS: [Reason, string][] = [['work', 'Wrong kind of work'], ['place', 'Wrong place'], ['level', 'Asks for too much'], ['company', 'Not this company']];
type Show = 'all' | 'mine' | Mark;

export default function Matches() {
  const { go } = useNav();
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

  const strong = me.matches.filter((m) => m.score >= STRONG && !m.closed && m.mark !== 'applied' && m.mark !== 'hidden').length;
  const first = list.find((m) => m.mark !== 'hidden')?.id; // the line about learning goes under one match only

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 28 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      refreshControl={<RefreshControl refreshing={pulling} tintColor={c.accent} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
      <Scene title={name ? `Hi, ${name}.` : 'Welcome.'} sub={status(me)} art="wide-me" />
      <View style={s.page}>
        <Stats list={[[strong, strong === 1 ? 'Strong match' : 'Strong matches'], [me.roles, 'Open roles'], [me.ready && me.ping && me.plan ? 'On' : 'Off', 'High alerts']]} />
        <Say bad text={bad || error} />
        {me.plan && me.ready ? <Score me={me} /> : null}
        {me.matches.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {chips.map(([k, t]) => <Chip key={k} role="radio" title={t} on={show === k} onPress={() => setShow(k)} />)}
          </ScrollView>
        ) : null}
        {list.map((m) => (m.mark === 'hidden' ? <Passed key={m.id} m={m} put={put} /> : <Role key={m.id} m={m} put={put} teach={m.id === first ? learned(me.matches) : ''} />))}
        {!list.length && me.plan ? (
          me.working ? <Empty art="t-check" title="Finding your matches" text="We're reading the closest roles. They'll show up here." />
            : !me.ready ? <Empty art="t-resume" title="Tell us what you want first"><Button title="Go to my profile" onPress={() => go('profile')} /></Empty>
            : show !== 'all' ? <Empty art="t-jobs" title="Nothing here yet" text="Pick another filter to see the rest." />
            : <Empty art="t-signpost" title="No good fits open right now" text="Loosen your fields or terms, or wait for the next opening."><Button title="Go to my profile" onPress={() => go('profile')} /></Empty>
        ) : null}
        {!me.plan ? <Empty art="t-jobs" title="Every open role is still here"><Button title={`Browse ${me.roles.toLocaleString('en-US')} open roles`} onPress={() => go('roles')} /></Empty> : null}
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
      <Scene title={error ? 'No connection.' : 'One second.'} sub={error || 'Loading your account.'} art="wide-quiet" />
      {error ? <View style={s.page}><Button title="Try again" busy={busy} onPress={async () => { setBusy(true); await retry(); setBusy(false); }} /></View> : null}
    </View>
  );
}

function Score({ me }: { me: Me }) {
  const { setMin } = useStore();
  const [n, setN] = useState(me.min_score);
  const [bad, setBad] = useState('');
  const live = me.matches.filter((m) => m.mark !== 'hidden' && !m.closed).map((m) => m.score);
  const fits = live.filter((x) => x >= n).length, best = Math.max(0, ...live), step = Math.floor(best / 5) * 5, d = hill(live);
  const save = async (v: number) => { if (v === me.min_score) return; setBad(''); try { await setMin(v); } catch (e) { setN(me.min_score); setBad((e as Error).message); } };
  return (
    <Card>
      <Text style={type.h3}>Email me at <Text style={{ color: c.accent }}>{n}</Text> or higher</Text>
      <Text style={[type.small, { marginTop: 4 }]}>{!me.ping ? 'Alert emails are off.' : fits ? `${fits} of your ${live.length} matches today` : best < 50 ? 'No matches yet' : `None yet. Your best is ${best}.`}</Text>
      {me.ping && !fits && best >= 50 ? <Button small look="line" title={`Use ${step}`} onPress={() => { setN(step); save(step); }} /> : null}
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

function Role({ m, put, teach }: { m: Match; put: (m: Match, k: Mark | null) => void; teach: string }) {
  const { me, skills } = useStore();
  const { go } = useNav();
  const last = skills?.done.find((d) => !d.redo && d.role === m.title && d.company === m.company);
  const strong = m.score >= STRONG;
  return (
    <Card style={strong ? { borderColor: c.accent } : undefined}>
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
      {m.closed || m.mark === 'applied' ? null : m.fix ? (
        <View style={s.fix}><Text style={type.label}>Fix this before you apply</Text><Text style={type.body}>{m.fix}</Text>
          <Text accessibilityRole="link" style={s.link} onPress={() => go('book', { chapter: 'chapter-7' })}>How to do it</Text></View>
      ) : me && !me.profile.blocks.length ? (
        <View style={s.fix}><Text style={type.label}>Fix this before you apply</Text><Text style={type.body}>Add your résumé, and we’ll tell you the one change that helps most.</Text>
          <Text accessibilityRole="link" style={s.link} onPress={() => go('profile')}>Add it now</Text></View>
      ) : null}
      {m.score >= GOOD && !m.closed ? (
        <View style={{ gap: 10, marginTop: 14 }}>
          <Reach m={m} />
          {skills && skills.tier !== 'none' ? (
            <View style={s.box}>
              <Text style={type.label}>Practice for this role</Text>
              <Text style={type.small}>{last ? `Your last session for it scored ${last.score}.` : 'An interview built from this posting and your résumé.'}</Text>
              <Button small look="line" title="Practice the interview" label={`Practice the interview: ${m.title}`} onPress={() => go('skills', { job: m.id })} />
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={{ gap: 8, marginTop: 16 }}>
        {!m.closed && m.url.startsWith('https:') ? <Button title="See the posting" label={`See the posting: ${m.title}`} onPress={() => { WebBrowser.openBrowserAsync(m.url).catch(() => {}); }} /> : null}
        <View style={s.acts}>
          <Button small look="line" title="Save" label={`Save: ${m.title}`} on={m.mark === 'saved'} onPress={() => put(m, m.mark === 'saved' ? null : 'saved')} />
          <Button small look="line" title="I applied" label={`I applied: ${m.title}`} on={m.mark === 'applied'} onPress={() => put(m, m.mark === 'applied' ? null : 'applied')} />
          <Button small look="line" title="Not for me" label={`Not for me: ${m.title}`} onPress={() => put(m, 'hidden')} />
        </View>
        {teach ? <Text style={type.small}>{teach}</Text> : null}
      </View>
    </Card>
  );
}
const Line = ({ sign, color, text }: { sign: string; color: string; text: string }) => (
  <View style={{ flexDirection: 'row', gap: 8 }}><Text style={{ fontFamily: f.bold, fontSize: 16, lineHeight: 23, width: 14, color }} aria-hidden>{sign}</Text>
    <Text style={[type.body, { flex: 1, fontSize: 16, lineHeight: 23 }, sign === '!' && { color }]}>{text}</Text></View>
);

function Passed({ m, put }: { m: Match; put: (m: Match, k: Mark | null, why?: Reason | null) => void }) {
  return (
    <Card style={{ gap: 10 }}>
      <Text style={[type.body, { fontSize: 15 }]}><Text style={{ fontFamily: f.bold }}>Not for you:</Text> {m.title}, {m.company}. {m.reason === 'company' ? "We won't show you new roles from them." : m.reason ? "Got it. We'll use that." : 'What was off?'}</Text>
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
  num: { fontFamily: f.head, fontSize: 48, lineHeight: 49, letterSpacing: -2.4, color: c.muted },
  grade: { fontFamily: f.heavy, fontSize: 14.5, color: c.muted },
  fix: { marginTop: 14, padding: 14, borderRadius: 14, backgroundColor: c.warm, gap: 3 },
  link: { fontFamily: f.bold, fontSize: 16, lineHeight: 24, paddingVertical: 4, color: c.night, textDecorationLine: 'underline' },
  box: { borderWidth: 2, borderColor: c.line, borderRadius: 14, padding: 14, gap: 10 },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
