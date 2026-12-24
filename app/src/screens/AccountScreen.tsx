import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { Button, Card, Hero, Say } from '../components/ui';
import { SITE } from '../lib/api';
import { day } from '../lib/rules';
import { useStore } from '../lib/store';
import type { Billing } from '../lib/types';
import { c, type } from '../theme';

// No price, no upgrade button and no link to checkout anywhere in the app until Gabe picks how it sells
// (Apple guideline 3.1.1). This screen only shows, cancels or keeps a plan someone already has.
function words(b: Billing): [string, string] {
  const till = day(b.until);
  switch (b.state) {
    case 'trial': return ['Premium: free week', till ? `Your first charge is on ${till}. Cancel before then and pay nothing.` : ''];
    case 'active': return ['Premium', till ? `Next charge: ${till}.` : ''];
    case 'ending': return ['Premium, cancelled', till ? `You keep it until ${till}. You won't be charged again.` : "You won't be charged again."];
    case 'owes': return ["Your payment didn't go through", 'Your matches and high alerts are paused.'];
    case 'free': return ['Premium, free for now', "You're not being charged."];
    case 'none': return ['No plan', "This email isn't on a plan."];
    default: return ["We couldn't load your plan", 'Try again in a minute.'];
  }
}

export default function AccountScreen() {
  const { me, api, signOut, forget, refresh } = useStore();
  const [plan, setPlan] = useState<Billing | null>(null);
  const [sure, setSure] = useState<'' | 'cancel' | 'delete'>('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });

  const get = useCallback(async (action: 'billing' | 'cancel' | 'keep', done = '') => {
    setBusy(true); setMsg({ text: '' });
    try { setPlan(await api<Billing>({ action })); setSure(''); if (done) { setMsg({ text: done }); refresh(); } }
    catch (e) { setPlan((p) => p ?? { state: 'unknown' }); setMsg({ text: (e as Error).message, bad: true }); }
    setBusy(false);
  }, [api, refresh]);
  useEffect(() => { get('billing'); }, [get]);

  const remove = async () => {
    setBusy(true); setMsg({ text: '' });
    try { await api({ action: 'delete' }); await forget(); } catch (e) { setMsg({ text: (e as Error).message, bad: true }); setBusy(false); }
  };
  const [title, text] = words(plan ?? { state: 'unknown' });
  const open = (path: string) => { WebBrowser.openBrowserAsync(SITE + path).catch(() => {}); };

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 28 }}>
      <Hero title="Account" sub={me?.email} />
      <View style={{ padding: 16, gap: 14 }}>
        <Card style={{ gap: 12 }}>
          {!plan ? <ActivityIndicator color={c.accent} accessibilityLabel="Loading your plan" /> : sure === 'cancel' ? (
            <>
              <Text style={type.h2}>Cancel your plan?</Text>
              <Text style={type.body}>{plan.state === 'owes' ? "It stops today, and we won't try your card again." : `You keep your matches and alerts until ${day(plan.until) || 'the end of your paid time'}. After that they stop, and you won't be charged again.`}</Text>
              <Button look="red" title="Yes, cancel my plan" busy={busy} onPress={() => get('cancel', 'Your plan is cancelled.')} />
              <Button look="line" title="Keep my plan" disabled={busy} onPress={() => setSure('')} />
            </>
          ) : (
            <>
              <Text style={type.h2}>{title}</Text>
              {text ? <Text style={type.body}>{text}</Text> : null}
              {['trial', 'active', 'owes'].includes(plan.state) ? <Button look="line" title="Cancel my plan" onPress={() => { setMsg({ text: '' }); setSure('cancel'); }} /> : null}
              {plan.state === 'ending' ? <Button title="Keep my plan after all" busy={busy} onPress={() => get('keep', 'Your plan is back on.')} /> : null}
              {plan.state === 'unknown' ? <Button look="line" title="Try again" busy={busy} onPress={() => get('billing')} /> : null}
            </>
          )}
          <Say bad={msg.bad} text={msg.text} />
        </Card>
        <Card style={{ gap: 8 }}>
          <Button look="line" title="Log out" disabled={busy} onPress={signOut} />
          <Button look="line" title="Privacy" onPress={() => open('/privacy.html')} />
          <Button look="line" title="Terms" onPress={() => open('/terms.html')} />
        </Card>
        <Card style={{ gap: 12 }}>
          <Text style={type.h2}>Delete your account</Text>
          {sure === 'delete' ? (
            <>
              <Text style={type.body}>Your profile, résumé and matches are erased for good. If you have a plan, it stops today and you won’t be charged again. Past charges aren’t refunded.</Text>
              <Button look="red" title="Delete my account" busy={busy} onPress={remove} />
              <Button look="line" title="Keep it" disabled={busy} onPress={() => setSure('')} />
            </>
          ) : <Button look="line" title="Delete my account" onPress={() => { setMsg({ text: '' }); setSure('delete'); }} />}
        </Card>
      </View>
    </ScrollView>
  );
}
