import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View, type ScrollViewInstance } from 'react-native';
import Resume from '../components/Resume';
import { Button, Chip, Field, Pick, Say, Scene, Section } from '../components/ui';
import { FIELD_GROUPS, FIELDS } from '../lib/fields';
import { type Trip, useNav } from '../lib/nav';
import { canSave, cap, month, monthName, nextTerms } from '../lib/rules';
import { useStore } from '../lib/store';
import type { Me, Profile } from '../lib/types';
import { c, type } from '../theme';
import { Waiting } from './Matches';

const YEARS = [['freshman', 'Freshman'], ['sophomore', 'Sophomore'], ['junior', 'Junior'], ['senior', 'Senior'], ['graduate', 'Grad student']] as const;
const LEVELS = [['bachelors', "Bachelor's"], ['masters', "Master's"], ['phd', 'PhD']] as const;
const AUTH = [['', 'Prefer not to say'], ['citizen', 'US citizen'], ['resident', 'Permanent resident, refugee or asylee'], ['visa', 'Student visa, or need sponsorship']] as const;
const KINDS = [['internship', 'Internships'], ['coop', 'Co-ops']];

export default function ProfileScreen({ trip }: { trip?: Trip }) {
  const { me, error, refresh } = useStore();
  return me ? <Form me={me} trip={trip} /> : <Waiting error={error} retry={refresh} />;
}

function Form({ me, trip }: { me: Me; trip?: Trip }) {
  const { go, agreed } = useNav();
  const { save } = useStore();
  // Starts from the whole profile, so anything this screen doesn't show is sent back unchanged.
  const [p, setP] = useState<Profile>(me.profile);
  const [ping, setPing] = useState(me.ping);
  const [only, setOnly] = useState(me.matches_only);
  const [dirty, setDirty] = useState(false);
  const [grad, setGrad] = useState(monthName(me.profile.grad)); // typed as words, kept as 2028-05
  const [start, setStart] = useState<{ i: number; n: number } | null>(null);
  const scroll = useRef<ScrollViewInstance>(null), added = useRef(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });
  // Changed on the website meanwhile: take the newer one, unless there are edits here.
  useEffect(() => { if (!dirty) { setP(me.profile); setGrad(monthName(me.profile.grad)); setPing(me.ping); setOnly(me.matches_only); } }, [me, dirty]);

  // A line from a practice report: into the editor, so they read it and press Save themselves.
  useEffect(() => {
    if (!trip?.add || added.current === trip.n) return;
    added.current = trip.n;
    const { title, line } = trip.add, blocks = [...(dirty ? p : me.profile).blocks];
    let i = blocks.findIndex((b) => b.title && b.title.toLowerCase() === title.toLowerCase());
    if (i < 0) i = blocks.push({ kind: 'project', title, org: '', dates: '', text: '' }) - 1;
    blocks[i] = { ...blocks[i]!, text: [blocks[i]!.text, line].filter(Boolean).join('\n') };
    set('blocks', blocks); setStart({ i, n: trip.n }); scroll.current?.scrollTo({ y: 0 });
  });

  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => { setP((x) => ({ ...x, [k]: v })); setDirty(true); setMsg({ text: '' }); };
  const flip = (k: 'fields' | 'terms' | 'kinds', v: string) => set(k, p[k].includes(v) ? p[k].filter((x) => x !== v) : [...p[k], v]);
  const terms = [...new Set([...p.terms, ...nextTerms()])];

  const send = () => {
    if (month(grad) === null) return setMsg({ text: 'Write your graduation month like May 2028.', bad: true });
    if (!canSave(p)) return setMsg({ text: "Pick a field, or say what you're looking for.", bad: true });
    agreed(async () => {
      setBusy(true);
      try { await save(p, { ping, matches_only: only }); setDirty(false); setMsg({ text: 'Saved.' }); go('matches'); } catch (e) { setMsg({ text: (e as Error).message, bad: true }); }
      setBusy(false);
    });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 28 }}>
        <Scene title="Your profile" sub="The more specific, the better the matches." art="wide-desk" />
        <View style={s.page}>
          <Resume blocks={p.blocks} change={(b) => set('blocks', b)} start={start}
            onRead={({ blocks, found }) => {
              // Fill what's blank, never what they typed.
              setP((x) => ({ ...x, ...Object.fromEntries(Object.entries(found).filter(([k, v]) => v && !x[k as keyof Profile])), blocks }));
              if (found.grad && !p.grad) setGrad(monthName(found.grad));
              setDirty(true); setMsg({ text: '' });
            }} />
          <Section art="t-badge" title="About you" text="Leave anything blank.">
            <Field label="First name" value={p.name} maxLength={80} onChangeText={(t) => set('name', t)} textContentType="givenName" />
            <Field label="School" value={p.school} maxLength={120} onChangeText={(t) => set('school', t)} />
            <Field label="Major" value={p.major} maxLength={120} onChangeText={(t) => set('major', t)} placeholder="Marketing, biology, mechanical engineering" />
            <Pick clear label="Working toward" list={LEVELS} value={p.level} set={(v) => set('level', v)} />
            <Pick clear label="Year" list={YEARS} value={p.year} set={(v) => set('year', v)} />
            <Field label="Graduation month" value={grad} maxLength={20} placeholder="May 2028" onChangeText={(t) => { setGrad(t); set('grad', month(t) ?? p.grad); }} />
            <Field label="GPA (optional)" value={p.gpa} maxLength={4} keyboardType="decimal-pad" onChangeText={(t) => set('gpa', t)} />
            <Pick label="Work status in the US (optional)" list={AUTH} value={p.auth} set={(v) => set('auth', v)} />
            <Text style={type.small}>Many defense and space roles are limited by law. This hides the ones you can’t take.</Text>
          </Section>
          <Section art="t-signpost" title="What you’re looking for">
            {FIELD_GROUPS.map(([g, ks]) => (
              <View key={g} style={{ gap: 8 }}><Text style={type.label}>{g}</Text>
                <View style={s.chips}>{ks.map((k) => <Chip key={k} title={FIELDS[k]!} on={p.fields.includes(k)} onPress={() => flip('fields', k)} />)}</View></View>
            ))}
            <Field label="Positions" value={p.positions} maxLength={400} onChangeText={(t) => set('positions', t)} placeholder="Brand marketing, propulsion test" />
            <View style={{ gap: 8 }}><Text style={type.label}>When</Text>
              <View style={s.chips}>{terms.map((t) => <Chip key={t} title={cap(t)} on={p.terms.includes(t)} onPress={() => flip('terms', t)} />)}</View></View>
            <View style={{ gap: 8 }}><Text style={type.label}>Type</Text>
              <View style={s.chips}>{KINDS.map(([k, t]) => <Chip key={k} title={t!} on={p.kinds.includes(k!)} onPress={() => flip('kinds', k!)} />)}</View></View>
            <Field label="Places you’d like" value={p.states} maxLength={300} onChangeText={(t) => set('states', t)} placeholder="Texas, Colorado, Chicago" hint="Strong matches elsewhere in the US still show up." />
            <Toggle label="Remote is fine" on={p.remote} set={(v) => set('remote', v)} />
            <Toggle label="Include roles outside the US" on={p.abroad} set={(v) => set('abroad', v)} />
            <Field label="Dream companies" value={p.dream} maxLength={400} onChangeText={(t) => set('dream', t)} placeholder="Blue Origin, Anduril" />
            <Field label="Companies to skip" value={p.avoid} maxLength={400} onChangeText={(t) => set('avoid', t)} />
          </Section>
          <Section art="t-dream" title="Notes for your matcher" text="Write it like you’d tell a friend.">
            <Field label="What should we know?" multiline value={p.notes} maxLength={2000} onChangeText={(t) => set('notes', t)} placeholder="I want hands-on test work, not a desk job. No sales roles." />
          </Section>
          <Section art="t-alert" title="High alerts">
            <Toggle label="Email me when a role fits" on={ping} set={(v) => { setPing(v); setDirty(true); setMsg({ text: '' }); }} />
            <Toggle label="Send only high alerts" on={only} set={(v) => { setOnly(v); setDirty(true); setMsg({ text: '' }); }} />
          </Section>
          <Button title={dirty || !me.ready ? 'Save and find my matches' : 'Saved'} busy={busy} disabled={!dirty && me.ready} onPress={send} />
          <Say bad={msg.bad} text={msg.text} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
const Toggle = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => (
  <View style={s.toggle}><Text style={[type.label, { flex: 1 }]}>{label}</Text>
    <Switch value={on} onValueChange={set} accessibilityLabel={label} trackColor={{ true: c.accent, false: '#cbd5e1' }} /></View>
);
const s = StyleSheet.create({
  page: { padding: 16, gap: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
});
