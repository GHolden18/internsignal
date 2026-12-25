import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Match } from '../lib/types';
import { c, type } from '../theme';
import { CopyButton } from './Html';
import { Button, Field, Say } from './ui';

/** Message someone who works there: a LinkedIn note and a longer message, written from their résumé. They send it themselves. */
export default function Reach({ m, named }: { m: Match; /** Say which role it's for (in the Playbook tab). */ named?: boolean }) {
  const { drafts, edit, write } = useStore();
  const { agreed } = useNav();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  const d = m.message && { ...m.message, ...drafts[m.id] };
  const run = (again: boolean) => agreed(async () => {
    setBusy(true); setBad('');
    try { await write(m.id, again); setOpen(true); } catch (e) { setBad((e as Error).message); }
    setBusy(false);
  });
  const head = <Text style={type.label}>{named ? `${m.title}, ${m.company}` : 'Message someone who works there'}</Text>;
  if (!d || !open) return (
    <View style={s.box}>
      {head}
      <Text style={type.small}>{named ? `Scored ${m.score}.` : d ? 'Your message is ready.' : "We'll write a LinkedIn note and a longer message from your résumé."}</Text>
      <Say bad text={bad} />
      <Button small look="line" title={busy ? 'Writing it' : d ? 'Show my message' : 'Write my message'} label={`${d ? 'Show' : 'Write'} my message: ${m.title}`} busy={busy} onPress={() => (d ? setOpen(true) : run(false))} />
    </View>
  );
  return (
    <View style={s.box}>
      {head}
      <Text style={type.small}>{d.people}</Text>
      <Button small look="line" title="Find people on LinkedIn" onPress={() => { WebBrowser.openBrowserAsync(`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${m.company} ${d.search}`)}`).catch(() => {}); }} />
      <Field label="1. To connect" side={`${d.note.length} of 200`} over={d.note.length > 200} multiline value={d.note} onChangeText={(note) => edit(m.id, { note })} />
      <CopyButton title="Copy the note" get={() => d.note} />
      <Field label="2. Right after you apply" multiline style={{ minHeight: 210 }} value={d.message} onChangeText={(message) => edit(m.id, { message })} />
      <CopyButton title="Copy the message" get={() => d.message} />
      <Say bad text={bad} />
      <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'center' }}>
        <Button small look="text" title={busy ? 'Writing new ones' : 'Write new ones'} busy={busy} onPress={() => run(true)} />
        <Button small look="text" title="Hide" onPress={() => setOpen(false)} />
      </View>
      <Text style={type.small}>Put their name where it says [Name], and check that every line is true for you.</Text>
    </View>
  );
}
const s = StyleSheet.create({ box: { borderWidth: 2, borderColor: c.line, borderRadius: 14, padding: 14, gap: 10 } });
