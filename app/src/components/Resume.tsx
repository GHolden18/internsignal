import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { KINDS } from '../lib/kinds';
import { useNav } from '../lib/nav';
import { pickPdf } from '../lib/pdf';
import { useStore } from '../lib/store';
import type { Block, Profile } from '../lib/types';
import { c, type } from '../theme';
import { Button, Field, Pick, Say, Section } from './ui';

type Found = Partial<Pick<Profile, 'name' | 'school' | 'major' | 'level' | 'year' | 'grad' | 'gpa'>>;
type Read = { blocks: Block[]; found: Found };

/** Upload or paste a résumé, then fix, add or delete the blocks. Nothing is stored until the profile is saved. */
export default function Resume({ blocks, change, onRead, start }: {
  blocks: Block[]; change: (b: Block[]) => void; onRead: (r: Read) => void;
  /** A block to open for editing, when a practice report adds one. */
  start: { i: number; n: number } | null;
}) {
  const { agreed } = useNav();
  const { api } = useStore();
  const [editing, setEditing] = useState(-1);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });
  const reading = useRef(false);
  useEffect(() => { if (start) setEditing(start.i); }, [start]);

  const read = (source: () => Promise<{ pdf: string } | { text: string } | null>) => agreed(async () => {
    if (reading.current) return;
    reading.current = true; setMsg({ text: '' });
    try {
      const src = await source();
      if (src) {
        setBusy(true);
        const d = await api<Read>({ action: 'resume', ...src });
        setEditing(-1); setPasting(false); setText(''); onRead(d);
        setMsg({ text: `Sorted into ${d.blocks.length} ${d.blocks.length === 1 ? 'block' : 'blocks'}. Check it, then save.` });
      }
    } catch (e) { setMsg({ text: (e as Error).message, bad: true }); }
    reading.current = false; setBusy(false);
  });
  const put = (i: number, b: Partial<Block>) => change(blocks.map((x, n) => (n === i ? { ...x, ...b } : x)));
  const done = () => { change(blocks.filter((b) => b.title.trim() || b.org.trim() || b.text.trim())); setEditing(-1); };
  const add = (kind: string) => {
    const kept = blocks.filter((b) => b.title.trim() || b.org.trim() || b.text.trim());
    change([...kept, { kind, title: '', org: '', dates: '', text: '' }]); setEditing(kept.length);
  };
  const empty = KINDS.filter(([k]) => !blocks.some((b) => b.kind === k));

  return (
    <Section art="t-resume" title="Your résumé" text="We read the file once and don't keep it.">
      <Button title={busy ? 'Reading your résumé' : blocks.length ? 'Upload a new PDF' : 'Upload a PDF'} busy={busy} onPress={() => read(async () => { const pdf = await pickPdf(); return pdf ? { pdf } : null; })} />
      {pasting ? (
        <>
          <Field label="Paste your résumé" multiline maxLength={30000} value={text} onChangeText={setText} />
          <Button look="line" title="Read it" disabled={busy || text.trim().length < 80} onPress={() => read(async () => ({ text }))} />
        </>
      ) : <Button look="text" title="Or paste the text" disabled={busy} onPress={() => setPasting(true)} />}
      {blocks.length ? <Text style={type.small}>A new résumé replaces these blocks.</Text> : null}
      <Say bad={msg.bad} text={msg.text} />
      {KINDS.filter(([k]) => blocks.some((b) => b.kind === k)).map(([kind, name, one, title, org, what]) => (
        <View key={kind} style={{ gap: 10 }}>
          <View style={s.head}><Text style={[type.h3, { flex: 1 }]}>{name}</Text><Button small look="text" title={`Add ${one}`} onPress={() => add(kind)} /></View>
          {blocks.map((b, i) => (b.kind !== kind ? null : i === editing ? (
            <View key={i} style={[s.block, { gap: 12, borderColor: c.tintEdge, backgroundColor: c.tint }]}>
              <Field label={title} value={b.title} maxLength={140} onChangeText={(t) => put(i, { title: t })} />
              {org ? <Field label={org} value={b.org} maxLength={140} onChangeText={(t) => put(i, { org: t })} /> : null}
              {org ? <Field label="Dates" value={b.dates} maxLength={60} onChangeText={(t) => put(i, { dates: t })} /> : null}
              <Pick label="Category" list={KINDS.map(([k, t]) => [k, t] as const)} value={b.kind} set={(k) => { if (k) put(i, { kind: k }); }} />
              <Field label={what} multiline value={b.text} maxLength={1200} onChangeText={(t) => put(i, { text: t })} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button small title="Done" onPress={done} />
                <Button small look="line" title="Delete" onPress={() => { change(blocks.filter((_, n) => n !== i)); setEditing(-1); }} />
              </View>
            </View>
          ) : (
            <View key={i} style={s.block}>
              <View style={s.head}>
                <View style={{ flex: 1 }}><Text style={type.label}>{b.title || b.org || 'Untitled'}</Text>
                  {(b.title && b.org) || b.dates ? <Text style={type.small}>{[b.title ? b.org : '', b.dates].filter(Boolean).join(' · ')}</Text> : null}</View>
                <Button small look="line" title="Edit" label={`Edit ${b.title || b.org}`} disabled={busy} onPress={() => setEditing(i)} />
              </View>
              {b.text ? <Text style={[type.small, { color: '#334155' }]}>{b.text}</Text> : null}
            </View>
          )))}
        </View>
      ))}
      <Text style={type.label}>{blocks.length ? 'Add a section' : 'Or build it by hand'}</Text>
      <View style={s.adds}>{empty.map(([k, name]) => <Button key={k} small look="line" title={`+ ${name}`} disabled={busy} onPress={() => add(k)} />)}</View>
    </Section>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  block: { borderWidth: 2, borderColor: c.line, borderRadius: 14, padding: 14, gap: 8 },
  adds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
