import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { desk, face } from '../lib/faces';
import { clock } from '../lib/talks';
import type { Line, Session } from '../lib/types';
import type { Call } from '../lib/voice';
import { c, f, type } from '../theme';
import { Button, Drawing, Field, Say } from './ui';

type Common = { session: Session; busy: boolean; note: string; leave: () => void };

/** A typed session, or a LinkedIn note to one person. */
export function Typed({ session: p, lines, busy, note, say, score, leave }: Common & {
  lines: Line[]; say: (text: string) => Promise<{ finished: boolean; worried: boolean } | undefined>; score: (text?: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [bad, setBad] = useState('');
  const [end, setEnd] = useState({ finished: false, worried: false });
  const scroll = useRef<ScrollViewInstance>(null);
  const left = p.turns - lines.filter((l) => l.who === 'S').length, done = end.finished || left <= 0;
  const waiting = !typing && lines[lines.length - 1]?.who === 'S'; // sent, but the answer never came
  const send = async (text: string) => {
    setBad(''); setTyping(true); if (text) setDraft('');
    try { const d = await say(text); if (d) setEnd({ finished: d.finished, worried: d.worried }); } catch (e) { setBad((e as Error).message); }
    setTyping(false);
  };
  const msg = p.scenario === 'message';
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={60}>
      <View style={s.head}>
        <Drawing xml={face(p.partner.name)} style={s.face} />
        <View style={{ flex: 1 }}>
          <Text style={[type.h3, { color: '#fff' }]} accessibilityRole="header">{msg ? `Write to ${p.partner.name}` : `${p.partner.name}, ${p.partner.job}`}</Text>
          <Text style={[type.small, { color: '#fff' }]}>{msg ? (p.role ? `Works on the team hiring for ${p.role} at ${p.company}.` : 'Gets about forty notes a week.') : `AI practice partner${p.role ? ` for ${p.role}` : ''}`}</Text>
          {msg ? null : <Text style={[type.small, { color: c.sky }]}>{done ? "That's the end" : left === 1 ? 'Last answer' : `Up to ${left} more answers`}</Text>}
        </View>
      </View>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled" onContentSizeChange={() => { if (!msg) scroll.current?.scrollToEnd({ animated: true }); }}>
        {msg ? (
          <>
            {p.brief ? <Text style={type.body}>{p.brief}</Text> : null}
            <Text style={type.body}>LinkedIn gives you 200 characters to say who you are, why them, and one small ask.</Text>
            <Field label="Your note" side={`${draft.length} of 200`} over={draft.length > 200} multiline maxLength={1500} value={draft} onChangeText={setDraft} />
            <Say bad text={note} />
            <Button title={busy ? 'Reading it' : "See if they'd answer"} busy={busy} disabled={!draft.trim()} onPress={() => score(draft.trim())} />
            <Button small look="text" title="Leave" disabled={busy} onPress={leave} />
          </>
        ) : lines.map((l, i) => (
          <View key={i} style={[s.line, l.who === 'S' && s.me]}><Text style={s.who}>{l.who === 'S' ? 'You' : p.partner.name}</Text><Text style={type.body} selectable>{l.text}</Text></View>
        ))}
        {typing ? <View style={s.line} accessibilityLiveRegion="polite"><Text style={s.who}>{p.partner.name}</Text><Text style={[type.body, { color: c.muted }]}>Typing…</Text></View> : null}
      </ScrollView>
      {msg ? null : (
        <View style={s.form}>
          <Say bad text={bad || note} />
          {end.worried ? (
            <>
              <Text style={type.body}>This session is closed, and it isn’t scored. You can call or text 988 anytime in the US.</Text>
              <Button title="Call 988" onPress={() => { Linking.openURL('tel:988').catch(() => {}); }} />
              <Button look="line" title="Text 988" onPress={() => { Linking.openURL('sms:988').catch(() => {}); }} />
              <Button small look="text" title="Back to Skills" onPress={leave} />
            </>
          ) : (
            <>
              {done || waiting ? null : <Field label="Your answer" multiline maxLength={3000} style={{ minHeight: 84, maxHeight: 150 }} editable={!typing} value={draft} onChangeText={setDraft} />}
              {waiting && !done ? <Button title="Try again" onPress={() => send('')} /> : done ? null : <Button title="Send" busy={typing} disabled={!draft.trim() || busy} onPress={() => send(draft.trim())} />}
              <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
                <Button small look={done ? 'blue' : 'line'} title={busy ? 'Scoring it, about 20 seconds' : done ? 'Get my score' : 'End and get my score'} busy={busy} disabled={typing} onPress={() => score()} />
                <Button small look="text" title="Leave" disabled={busy || typing} onPress={leave} />
              </View>
            </>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/** A spoken session: the partner across the desk, their words as captions, and the time left. */
export function Spoken({ session: p, call, on, said, busy, note, score, leave }: Common & { call: Call | null; on: boolean; said: string; score: () => void }) {
  const { bottom } = useSafeAreaInsets();
  const [muted, setMuted] = useState(false);
  const [caps, setCaps] = useState(true);
  const [ending, setEnding] = useState(false);
  const [left, setLeft] = useState(p.limit_s);
  const over = !call && !busy; // it ended, and scoring didn't work yet
  useEffect(() => {
    if (!call) return;
    const t = setInterval(() => setLeft(Math.max(0, (call.stop - Date.now()) / 1000)), 500);
    return () => clearInterval(t);
  }, [call]);
  const state = over ? 'The call has ended.' : ending || (!call && on) ? 'Scoring it. This takes about 20 seconds.' : muted ? "You're muted." : on ? 'Connected. Take the time you need to think.' : 'Connecting';
  const words = said.length > 160 ? `… ${said.slice(-160).replace(/^\S*\s/, '')}` : said;
  return (
    <ScrollView style={{ backgroundColor: c.room }} contentContainerStyle={{ flexGrow: 1, paddingBottom: bottom + 24 }}>
      <Drawing xml={desk(p.partner.name)} style={{ height: 230 }} />
      <View style={{ padding: 20, alignItems: 'center', gap: 10, flexGrow: 1 }}>
        <Text style={[type.h2, { color: '#fff', textAlign: 'center' }]} accessibilityRole="header">{p.partner.name}, {p.partner.job}</Text>
        <Text style={[type.body, { color: c.sky, textAlign: 'center' }]}>AI practice partner{p.role ? ` for ${p.role}` : ''}</Text>
        <Wave call={ending ? null : call} />
        <Text style={s.caption}>{caps ? words : ''}</Text>
        <Text style={[type.body, { color: '#fff', textAlign: 'center' }]} accessibilityLiveRegion="polite">{state}</Text>
        {note ? <Text accessibilityRole="alert" style={[type.label, { color: c.sun, textAlign: 'center' }]}>{note}</Text> : null}
        {call && !ending ? (
          <>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button look="clear" title={muted ? 'Unmute' : 'Mute'} on={muted} onPress={() => { call.mute(!muted); setMuted(!muted); }} />
              <Button look="clear" title={caps ? 'Hide captions' : 'Show captions'} onPress={() => setCaps(!caps)} />
            </View>
            <Button look="sun" title="End and get my score" onPress={() => { setEnding(true); call.hang(); }} />
          </>
        ) : over ? (
          <><Button look="sun" title="Get my score" onPress={score} /><Button look="clear" title="Leave" onPress={leave} /></>
        ) : null}
        <Text style={[type.small, { color: c.sky, textAlign: 'center' }]}>{clock(left)} left. We keep the words, not the recording.</Text>
      </View>
    </ScrollView>
  );
}

/** Bars that move with their voice. Still, for people who asked their phone for less motion. */
function Wave({ call }: { call: Call | null }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!call) return setNow(0);
    let t: ReturnType<typeof setInterval> | undefined, gone = false;
    AccessibilityInfo.isReduceMotionEnabled().then((still) => { if (!still && !gone) t = setInterval(() => { call.level().then((v) => { if (!gone) setNow(v); }).catch(() => {}); }, 120); });
    return () => { gone = true; clearInterval(t); };
  }, [call]);
  return (
    <View style={s.wave} aria-hidden accessibilityElementsHidden>
      {Array.from({ length: 17 }, (_, i) => <View key={i} style={{ width: 9, borderRadius: 9, backgroundColor: c.sun, height: 7 + 57 * Math.min(1, now * 2.2) * (1 - Math.abs(i - 8) / 10) * (i % 2 ? 0.75 : 1) }} />)}
    </View>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, backgroundColor: c.room },
  face: { width: 68, height: 68, borderRadius: 34 },
  line: { alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: c.tint, borderRadius: 16, paddingHorizontal: 15, paddingVertical: 11 },
  me: { alignSelf: 'flex-end', backgroundColor: c.on },
  who: { fontFamily: f.heavy, fontSize: 14, lineHeight: 20, color: c.ink },
  form: { padding: 16, paddingTop: 12, gap: 10, borderTopWidth: 2, borderTopColor: c.line },
  wave: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 64, marginVertical: 8 },
  caption: { fontFamily: f.head, fontSize: 21, lineHeight: 28, letterSpacing: -0.4, color: '#fff', textAlign: 'center', minHeight: 84 },
});
