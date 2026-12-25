import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { SITE } from '../lib/api';
import { keep } from '../lib/session';
import { type } from '../theme';
import { Button, Card } from './ui';

const KEY = { text: 'internsignal.ai-ok-2', voice: 'internsignal.voice-ok' }; // a new sharing needs a new key, so everyone is asked again
const WORDS = {
  text: ['Share your profile with our AI?', "To read your résumé, score roles, write your messages and run practice, we send what you told us to Anthropic, the company that runs the AI. When we score roles, your name and email are left out."],
  voice: ['Practice out loud with an AI?', 'Your voice goes straight to OpenAI, which plays your practice partner, along with notes about the role and your résumé. We keep the words, never a recording.'],
} as const;

/** Apple 5.1.2(i): ask before personal data goes to an outside AI. Once for each kind. */
export function useConsent() {
  const [ask, setAsk] = useState<null | { run: () => void; kind: 'text' | 'voice' }>(null);
  const agreed = useCallback(async (run: () => void, voice?: boolean) => {
    const kind = voice ? 'voice' : 'text';
    if (await keep.get(KEY[kind])) run(); else setAsk({ run, kind });
  }, []);
  const yes = async () => {
    if (!ask) return;
    await keep.set(KEY[ask.kind], new Date().toISOString()).catch(() => {});
    setAsk(null); setTimeout(ask.run, 450); // iOS can't open the file picker until this sheet has gone
  };
  const [title, body] = WORDS[ask?.kind ?? 'text'];
  const sheet = (
    <Modal visible={!!ask} transparent animationType="fade" onRequestClose={() => setAsk(null)}>
      <View style={s.dim}>
        <Card style={{ gap: 12 }}>
          <Text style={type.h2}>{title}</Text>
          <Text style={type.body}>{body}</Text>
          <Button title="Agree" onPress={yes} />
          <Button look="line" title="Not now" onPress={() => setAsk(null)} />
          <Button look="text" title="Privacy policy" onPress={() => { WebBrowser.openBrowserAsync(`${SITE}/privacy.html`).catch(() => {}); }} />
        </Card>
      </View>
    </Modal>
  );
  return { agreed, sheet };
}
const s = StyleSheet.create({ dim: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(7,19,43,.6)' } });
