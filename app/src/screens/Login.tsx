import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Field, Hero, Say } from '../components/ui';
import { call } from '../lib/api';
import { useStore } from '../lib/store';
import { c, f } from '../theme';

/** Emailed 6-digit code, the same one the website uses. No passwords. */
export default function Login({ why }: { why: string }) {
  const { signIn } = useStore();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });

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
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.night }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
        <Hero fill title={sent ? 'Check your email.' : 'Log in.'} sub={sent ? `We sent a 6-digit code to ${sent}.` : why}>
          <View style={s.form}>
            {sent ? (
              <>
                <Field night label="Code" value={code} placeholder="123456" keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={9}
                  onChangeText={(t) => { const d = t.replace(/\D/g, '').slice(0, 6); setCode(d); if (d.length === 6 && code.length < 6 && !busy) enter(d); }} />
                <Button title="Log in" busy={busy} onPress={() => enter(code)} />
                <Say night bad={msg.bad} text={msg.bad ? msg.text : ''} />
                {msg.text && !msg.bad ? <Text style={s.fine}>{msg.text}</Text> : null}
                <Text style={s.fine}>It’s from InternSignal Login. In Gmail, look under Updates or Promotions, then spam.</Text>
                <View style={s.row}>
                  <Button small look="line" title="Send it again" disabled={busy} onPress={() => ask(sent)} />
                  <Button small look="line" title="Use another email" disabled={busy} onPress={() => { setSent(''); setMsg({ text: '' }); }} />
                </View>
              </>
            ) : (
              <>
                <Field night label="Email" value={email} onChangeText={setEmail} placeholder="you@school.edu" keyboardType="email-address" textContentType="emailAddress"
                  autoComplete="email" autoCapitalize="none" autoCorrect={false} returnKeyType="send" onSubmitEditing={() => ask(email.trim().toLowerCase())} />
                <Button title="Email me a code" busy={busy} onPress={() => ask(email.trim().toLowerCase())} />
                <Say night bad={msg.bad} text={msg.text} />
              </>
            )}
          </View>
        </Hero>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({
  form: { marginTop: 28, gap: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fine: { fontFamily: f.body, fontSize: 14, lineHeight: 20, color: c.onNightSoft },
});
