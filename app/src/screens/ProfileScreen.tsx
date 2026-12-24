import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Resume from '../components/Resume';
import { Button, Card, Chip, Field, Hero, Say } from '../components/ui';
import { SITE } from '../lib/api';
import { FIELD_GROUPS, FIELDS } from '../lib/fields';
import { canSave, cap, nextTerms } from '../lib/rules';
import { keep } from '../lib/session';
import { useStore } from '../lib/store';
import type { Me, Profile } from '../lib/types';
import { c, type } from '../theme';
import { Waiting } from './Matches';

const YEARS = [['freshman', 'Freshman'], ['sophomore', 'Sophomore'], ['junior', 'Junior'], ['senior', 'Senior'], ['graduate', 'Grad student']];
const KINDS = [['internship', 'Internships'], ['coop', 'Co-ops']];
const AGREED = 'internsignal.ai-ok';

export default function ProfileScreen({ done }: { done: () => void }) {
  const { me, error, refresh } = useStore();
  return me ? <Form me={me} done={done} /> : <Waiting error={error} retry={refresh} />;
}

function Form({ me, done }: { me: Me; done: () => void }) {
  const { save } = useStore();
  // Starts from the whole profile, so anything this screen doesn't show (GPA, work status, dream companies) is sent back unchanged.
  const [p, setP] = useState<Profile>(me.profile);
  const [ping, setPing] = useState(me.ping);
  const [only, setOnly] = useState(me.matches_only);
  const [dirty, setDirty] = useState(false);
  const [ask, setAsk] = useState<null | { run: () => void }>(null); // waiting for a yes before anything goes to the AI
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });
  // Changed on the website meanwhile: take the newer one, unless there are edits here.
  useEffect(() => { if (!dirty) { setP(me.profile); setPing(me.ping); setOnly(me.matches_only); } }, [me, dirty]);

  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => { setP((x) => ({ ...x, [k]: v })); setDirty(true); setMsg({ text: '' }); };
  const flip = (k: 'fields' | 'terms' | 'kinds', v: string) => set(k, p[k].includes(v) ? p[k].filter((x) => x !== v) : [...p[k], v]);
  const terms = [...new Set([...p.terms, ...nextTerms()])];

  /** Apple 5.1.2(i): ask before sharing personal data with an outside AI. Once is enough. */
  const agreed = async (run: () => void) => { if (await keep.get(AGREED)) run(); else setAsk({ run }); };
  const yes = async () => { await keep.set(AGREED, new Date().toISOString()).catch(() => {}); const run = ask?.run; setAsk(null);
    setTimeout(() => run?.(), 450); // iOS can't open the file picker until this sheet has gone
  };
  const go = () => {
    if (!canSave(p)) return setMsg({ text: "Pick a field, or say what you're looking for.", bad: true });
    agreed(async () => {
      setBusy(true);
      try { await save(p, { ping, matches_only: only }); setDirty(false); setMsg({ text: 'Saved.' }); done(); } catch (e) { setMsg({ text: (e as Error).message, bad: true }); }
      setBusy(false);
    });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 28 }}>
        <Hero title="Profile" sub="The more specific, the better the matches." />
        <View style={s.page}>
          <Card style={s.sec}>
            <Text style={type.h2}>What you want</Text>
            {FIELD_GROUPS.map(([g, ks]) => (
              <View key={g} style={{ gap: 8 }}><Text style={type.label}>{g}</Text>
                <View style={s.chips}>{ks.map((k) => <Chip key={k} title={FIELDS[k]} on={p.fields.includes(k)} onPress={() => flip('fields', k)} />)}</View></View>
            ))}
            <Field label="Positions" value={p.positions} maxLength={400} onChangeText={(t) => set('positions', t)} placeholder="Brand marketing, propulsion test" />
            <View style={{ gap: 8 }}><Text style={type.label}>When</Text>
              <View style={s.chips}>{terms.map((t) => <Chip key={t} title={cap(t)} on={p.terms.includes(t)} onPress={() => flip('terms', t)} />)}</View></View>
            <View style={{ gap: 8 }}><Text style={type.label}>Type</Text>
              <View style={s.chips}>{KINDS.map(([k, t]) => <Chip key={k} title={t} on={p.kinds.includes(k)} onPress={() => flip('kinds', k)} />)}</View></View>
            <Field label="Places you’d like" value={p.states} maxLength={300} onChangeText={(t) => set('states', t)} placeholder="Texas, Colorado, Chicago" />
            <Toggle label="Remote is fine" on={p.remote} set={(v) => set('remote', v)} />
            <Toggle label="Include roles outside the US" on={p.abroad} set={(v) => set('abroad', v)} />
            <Field label="Notes for your matcher" multiline value={p.notes} maxLength={2000} onChangeText={(t) => set('notes', t)} placeholder="Hands-on test work, not a desk job." />
          </Card>
          <Card style={s.sec}>
            <Text style={type.h2}>About you</Text>
            <Field label="Name" value={p.name} maxLength={80} onChangeText={(t) => set('name', t)} textContentType="name" />
            <Field label="School" value={p.school} maxLength={120} onChangeText={(t) => set('school', t)} />
            <Field label="Major" value={p.major} maxLength={120} onChangeText={(t) => set('major', t)} />
            <View style={{ gap: 8 }}><Text style={type.label}>Year</Text>
              <View style={s.chips}>{YEARS.map(([k, t]) => <Chip key={k} role="radio" title={t} on={p.year === k} onPress={() => set('year', p.year === k ? '' : k)} />)}</View></View>
          </Card>
          <Resume blocks={p.blocks} change={(b) => set('blocks', b)} agreed={agreed}
            onRead={({ blocks, found }) => {
              // Fill what's blank, never what they typed.
              setP((x) => ({ ...x, ...Object.fromEntries(Object.entries(found).filter(([k, v]) => v && !x[k as keyof Profile])), blocks }));
              setDirty(true); setMsg({ text: '' });
            }} />
          <Card style={s.sec}>
            <Text style={type.h2}>High alerts</Text>
            <Toggle label="Email me when a role fits" on={ping} set={(v) => { setPing(v); setDirty(true); setMsg({ text: '' }); }} />
            <Toggle label="Send only high alerts" on={only} set={(v) => { setOnly(v); setDirty(true); setMsg({ text: '' }); }} />
          </Card>
          <Button title={dirty || !me.ready ? 'Save and find my matches' : 'Saved'} busy={busy} disabled={!dirty && me.ready} onPress={go} />
          <Say bad={msg.bad} text={msg.text} />
        </View>
      </ScrollView>
      <Modal visible={!!ask} transparent animationType="fade" onRequestClose={() => setAsk(null)}>
        <View style={s.dim}>
          <Card style={{ gap: 12 }}>
            <Text style={type.h2}>Share your profile with our AI?</Text>
            <Text style={type.body}>To read your résumé and score roles, we send them and what you told us to Anthropic, the company that runs the AI. When we score roles, your name and email are left out.</Text>
            <Button title="Agree" onPress={yes} />
            <Button look="line" title="Not now" onPress={() => setAsk(null)} />
            <Button look="text" title="Privacy policy" onPress={() => { WebBrowser.openBrowserAsync(`${SITE}/privacy.html`).catch(() => {}); }} />
          </Card>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
const Toggle = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => (
  <View style={s.toggle}><Text style={[type.label, { flex: 1 }]}>{label}</Text>
    <Switch value={on} onValueChange={set} accessibilityLabel={label} trackColor={{ true: c.accent, false: '#cbd5e1' }} /></View>
);
const s = StyleSheet.create({
  page: { padding: 16, gap: 14 }, sec: { gap: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  dim: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(7,9,13,.6)' },
});
