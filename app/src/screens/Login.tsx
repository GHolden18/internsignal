import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { Button, Field, Say, Scene, Tiles } from '../components/ui';
import { call } from '../lib/api';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import { c, f, type } from '../theme';

/** Emailed 6-digit code, the same one the website uses. No passwords. `home` also shows what the website's front page does. */
export default function Login({ home }: { home?: boolean }) {
  const { signIn } = useStore();
  const { go } = useNav();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });

  const scroll = useRef<ScrollViewInstance>(null);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [sent]);

  const run = async (job: () => Promise<void>) => {
    setBusy(true); setMsg({ text: '' });
    try { await job(); } catch (e) { setMsg({ text: (e as Error).message, bad: true }); }
    setBusy(false);
  };
  const ask = (to: string) => run(async () => {
    const again = sent === to;
    await call({ action: 'login', email: to }); setSent(to); setCode('');
    if (again) setMsg({ text: 'Sent. Use the newest email.' });
  });
  const enter = (digits: string) => run(async () => {
    if (digits.length !== 6) throw new Error('Type the 6 digits from the email.');
    const d = await call<{ session: string }>({ action: 'verify', email: sent, code: digits });
    await signIn(d.session);
  });

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        {sent ? <Scene title="Check your email." sub={`We sent a 6-digit code to ${sent}.`} art="wide-mail" />
          : home ? <Scene tall title="Know the second it opens." sub="New internships for every major. We flag the ones that fit you." art="hero-door" />
          : <Scene title="Welcome back." sub="Your matches are waiting." art="hero-desk" />}
        <View style={s.page}>
          <View style={s.form}>
            {sent ? (
              <>
                <Field label="Code" value={code} placeholder="123456" keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={9}
                  onChangeText={(t) => { const d = t.replace(/\D/g, '').slice(0, 6); setCode(d); if (d.length === 6 && code.length < 6 && !busy) enter(d); }} />
                <Button look="sun" title="Log in" busy={busy} onPress={() => enter(code)} />
                <Say bad={msg.bad} text={msg.text} />
                <Text style={type.small}>It’s from InternSignal Login. In Gmail, look under Updates or Promotions, then spam.</Text>
                <Button small look="line" title="Send it again" disabled={busy} onPress={() => ask(sent)} />
                <Button small look="line" title="Use another email" disabled={busy} onPress={() => { setSent(''); setMsg({ text: '' }); }} />
              </>
            ) : (
              <>
                <Text style={type.h2} accessibilityRole="header">Log in</Text>
                <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@school.edu" keyboardType="email-address" textContentType="emailAddress"
                  autoComplete="email" autoCapitalize="none" autoCorrect={false} returnKeyType="send" onSubmitEditing={() => ask(email.trim().toLowerCase())} />
                <Button look="sun" title="Email me a code" busy={busy} onPress={() => ask(email.trim().toLowerCase())} />
                <Say bad={msg.bad} text={msg.text} />
              </>
            )}
          </View>
          {home && !sent ? <Front browse={() => go('roles')} read={() => go('book')} /> : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** The website's front page, without prices. */
const Front = ({ browse, read }: { browse: () => void; read: () => void }) => (
  <>
    <Tiles list={[
      { art: 't-alert', name: 'Find it first', line: 'Straight from company job boards, minutes after a role goes up.' },
      { art: 't-coffee', name: 'Land it', line: 'Who to reach, what to send, and how a short call becomes a referral.' },
      { art: 't-majors', name: 'Every major', line: 'Finance, biology, design, engineering, policy and more.' },
    ]} />
    <Button wide look="line" title="Browse open roles" onPress={browse} />
    <View style={s.fit}>
      <Text style={[type.h2, { textAlign: 'center' }]} accessibilityRole="header">We tell you which ones fit.</Text>
      <View style={s.sample} accessible accessibilityLabel="Example match: Brand Marketing Intern, score 88, because of your campus event campaign, with one résumé fix to make before applying">
        <Text style={s.score}>88</Text>
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={type.h3}>Brand Marketing Intern</Text>
          <Text style={type.body}>✓ Your campus event campaign is close to what this team does</Text>
          <View style={s.fix}><Text style={type.body}><Text style={{ fontFamily: f.heavy }}>Fix this first:</Text> say how many people your campaign reached.</Text></View>
          <Text style={type.small}>An example match</Text>
        </View>
      </View>
    </View>
    <Tiles list={[
      { art: 't-slider', name: 'You set the bar', line: 'Pick a score. We only email you above it.' },
      { art: 't-fix', name: 'A résumé fix', line: 'One change to make for each match.' },
      { art: 't-learn', name: 'It learns', line: 'Save or skip roles, and your scores adjust.' },
      { art: 't-note', name: 'A message, ready', line: 'A note to someone there, for your stronger matches.' },
    ]} />
    <View style={{ marginHorizontal: -16 }}>
      <Scene warm title="Land it." sub="The steps behind two NASA internships and a defense-industry return offer." art="hero-playbook">
        <Button title="Read the free chapter" onPress={read} />
      </Scene>
    </View>
  </>
);
const s = StyleSheet.create({
  page: { padding: 16, gap: 32 },
  form: { gap: 14, padding: 20, borderRadius: 22, backgroundColor: c.tint },
  fit: { padding: 18, paddingTop: 26, gap: 18, borderRadius: 22, backgroundColor: c.tint },
  sample: { flexDirection: 'row', gap: 14, padding: 16, borderRadius: 20, backgroundColor: '#fff' },
  score: { fontFamily: f.head, fontSize: 50, lineHeight: 52, letterSpacing: -2.4, color: c.accent },
  fix: { padding: 12, borderRadius: 12, backgroundColor: c.warm },
});
