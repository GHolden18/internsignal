import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNav } from '../lib/nav';
import type { Report as Read, Session } from '../lib/types';
import { c, f, type } from '../theme';
import { Button, Card, Say } from './ui';

const times = (n = 0) => `${n} ${n === 1 ? 'time' : 'times'}`;

/** What to change first, how they scored, and what to keep doing. Same words as the website's report. */
export default function Report({ session: p, report: r, busy, note, back, redo, again, erase }: {
  session: Session; report: Read; busy: boolean; note: string; back: () => void; redo: () => void; again: () => void; erase: () => void;
}) {
  const { go } = useNav();
  const [sure, setSure] = useState(false);
  const [added, setAdded] = useState(false);
  const q = r.stats, msg = p.scenario === 'message';
  const facts = q.share ? `You talked ${q.share}% of the time, at ${q.pace} words a minute. Your longest answer was ${q.longest} seconds.` : msg ? '' : `Your answers averaged ${q.average} words. You said “I” ${times(q.i)} and “we” ${times(q.we)}.`;
  const retry = r.redo ? 'Try that question again' : msg ? 'Write it again' : p.scenario === 'call' ? 'Try the call again' : '';
  return (
    <>
      {msg && r.reply ? <Card style={{ gap: 6 }}><Text style={type.h3}>Would {p.partner.name} answer?</Text><Text style={type.body}>{r.reply}</Text></Card> : null}
      <Card style={s.first}>
        <Text style={type.h2} accessibilityRole="header">Change this first</Text>
        <Text style={type.body}>{r.fix}</Text>
        {r.said ? (
          <>
            <View style={s.inner}><Text style={type.h3}>What you {p.mode === 'voice' ? 'said' : 'wrote'}</Text><Text style={type.body}>“{r.said}”</Text></View>
            <View style={s.inner}><Text style={type.h3}>The same facts, in a stronger order</Text><Text style={type.body}>{r.better}</Text></View>
          </>
        ) : null}
        {r.redo ? <Text style={type.body}>The question: “{r.redo}”</Text> : null}
        <Say bad text={note} />
        {retry ? <Button title={busy ? 'Setting it up' : retry} busy={busy} onPress={r.redo ? redo : again} /> : null}
        <Button look="line" title={`Read “${r.chapter_name}” in the playbook`} onPress={() => go('book', { chapter: r.chapter })} />
      </Card>
      <Card style={{ gap: 4 }}>
        <Text style={type.h2} accessibilityRole="header">How you scored</Text>
        {r.levels.map((l) => (
          <View key={l.name} style={s.crit}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Text style={[type.label, { flex: 1 }]}>{l.name}</Text>
              <View style={{ flexDirection: 'row', gap: 4 }} accessible accessibilityLabel={`${l.level} out of 5`}>{[1, 2, 3, 4, 5].map((i) => <View key={i} style={[s.dot, i <= l.level && { backgroundColor: c.accent }]} />)}</View>
            </View>
            <Text style={type.body}>{l.why}</Text>
            {l.quotes.map((x) => <Text key={x} style={type.small}>“{x}”</Text>)}
          </View>
        ))}
      </Card>
      {r.resume_add && !added ? (
        <Card style={{ gap: 10 }}>
          <Text style={type.h3}>Put this on your résumé</Text>
          <Text style={type.body}>You said something true and specific that your résumé leaves out:</Text>
          <Text style={[type.body, { fontFamily: f.heavy }]}>{r.resume_add.line}</Text>
          <Button title="Add it to my profile" onPress={() => { setAdded(true); go('profile', { add: r.resume_add! }); }} />
          <Button look="line" title="That's not right" onPress={() => setAdded(true)} />
        </Card>
      ) : null}
      <Card style={{ gap: 8 }}><Text style={type.h3}>Keep doing this</Text><Text style={type.body}>{r.best}</Text>{facts ? <Text style={type.small}>{facts}</Text> : null}</Card>
      <Button look="line" title="Back to Skills" disabled={busy} onPress={back} />
      <Button small look="text" title={sure ? 'Yes, erase this session' : 'Erase this session'} disabled={busy} onPress={() => (sure ? erase() : setSure(true))} />
      <Text style={type.small}>Scores come from AI reading the transcript. It can miss things, and a score doesn’t predict whether you’ll get an offer.</Text>
    </>
  );
}
const s = StyleSheet.create({
  first: { backgroundColor: c.warm, borderColor: c.warm, gap: 12 },
  inner: { backgroundColor: '#fff', borderRadius: 14, padding: 14, gap: 6 },
  crit: { borderTopWidth: 2, borderTopColor: c.line, paddingVertical: 14, gap: 6 },
  dot: { width: 19, height: 8, borderRadius: 9, backgroundColor: c.line },
});
