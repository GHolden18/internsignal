import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, Text, View } from 'react-native';
import { Button, Card, Say, Scene } from '../components/ui';
import { SITE } from '../lib/api';
import { biller, day } from '../lib/rules';
import { useStore } from '../lib/store';
import type { Billing } from '../lib/types';
import { c, type } from '../theme';

// No price, no upgrade button and no link to checkout anywhere in the app until Apple purchases are built
// (Apple guideline 3.1.1).
// Gabe, Dec 24 2026: a plan is changed only where it was bought. Bought on the website: this app shows it and links
// there, and never cancels, restarts or bills it. That includes deleting the account, which stops a website plan.
// Bought through Apple: managed in Apple's subscriptions list.
const MANAGE = { website: `${SITE}/account/#billing`, apple: 'https://apps.apple.com/account/subscriptions' };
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
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');

  const load = useCallback(async () => {
    try { const b = await api<Billing>({ action: 'billing' }); setPlan(b); return b; }
    catch (e) { setPlan({ state: 'unknown' }); setBad((e as Error).message); return null; }
  }, [api]);
  useEffect(() => { load(); }, [load]);

  const store = plan && biller(plan);
  const run = async (job: () => Promise<unknown>) => { setBusy(true); setBad(''); await job(); setBusy(false); };
  const web = (url: string) => WebBrowser.openBrowserAsync(url).catch(() => {});
  /** Opens the place it was bought, then looks again. */
  const manage = () => run(async () => {
    if (store === 'apple') await Linking.openURL(MANAGE.apple).catch(() => {}); else await web(MANAGE.website);
    await load(); refresh();
  });
  const remove = () => run(async () => {
    const now = await load(); // a plan could have started on the website since this screen opened
    if (!now || now.state === 'unknown' || biller(now) === 'website') return;
    try { await api({ action: 'delete' }); await forget(); } catch (e) { setBad((e as Error).message); }
  });
  const [title, text] = words(plan ?? { state: 'unknown' });

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 28 }}>
      <Scene title="Account" sub={me?.email} art="wide-company" />
      <View style={{ padding: 16, gap: 14 }}>
        <Card style={{ gap: 12 }}>
          {!plan ? <ActivityIndicator color={c.accent} accessibilityLabel="Loading your plan" /> : (
            <>
              <Text style={type.h2}>{title}</Text>
              {text ? <Text style={type.body}>{text}</Text> : null}
              {store ? <Text style={type.body}>{store === 'apple' ? 'You bought this through Apple, so you change or cancel it there.' : 'You bought this on our website, so you change or cancel it there.'}</Text> : null}
              {store ? <Button look="line" title={store === 'apple' ? 'Manage in Apple subscriptions' : 'Manage on the website'} busy={busy} onPress={manage} /> : null}
              {plan.state === 'unknown' ? <Button look="line" title="Try again" busy={busy} onPress={() => run(load)} /> : null}
            </>
          )}
          <Say bad text={bad} />
        </Card>
        <Card style={{ gap: 8 }}>
          <Button look="line" title="Log out" disabled={busy} onPress={signOut} />
          <Button look="line" title="Privacy" onPress={() => { web(`${SITE}/privacy.html`); }} />
          <Button look="line" title="Terms, refunds and contact" onPress={() => { web(`${SITE}/terms.html`); }} />
        </Card>
        {plan && plan.state !== 'unknown' ? (
          <Card style={{ gap: 12 }}>
            <Text style={type.h2}>Delete your account</Text>
            {store === 'website' ? (
              <>
                <Text style={type.body}>Deleting stops your website plan too, so you finish it there.</Text>
                <Button look="line" title="Delete on the website" busy={busy} onPress={manage} />
              </>
            ) : sure ? (
              <>
                <Text style={type.body}>Your profile, résumé and matches are erased for good.</Text>
                {store === 'apple' && plan.state !== 'ending' ? (
                  <>
                    <Text style={type.label}>Apple keeps charging you until you cancel with them. Do that first.</Text>
                    <Button title="Cancel with Apple" busy={busy} onPress={manage} />
                  </>
                ) : null}
                <Button look="red" title="Delete my account" busy={busy} onPress={remove} />
                <Button look="line" title="Keep it" disabled={busy} onPress={() => setSure(false)} />
              </>
            ) : <Button look="line" title="Delete my account" onPress={() => { setBad(''); setSure(true); }} />}
          </Card>
        ) : null}
      </View>
    </ScrollView>
  );
}
