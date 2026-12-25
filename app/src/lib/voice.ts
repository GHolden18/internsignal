import { loud, mic, newPeer, play } from './rtc';
import type { Line } from './types';

export type Call = {
  lines: Line[];
  hang: () => void;
  mute: (on: boolean) => void;
  /** 0 to 1, how loud they are right now. */
  level: () => Promise<number>;
  /** When our own clock stops it. */
  stop: number;
};
type Hooks = {
  connect: (sdp: string) => Promise<{ sdp: string }>;
  started: () => void;
  heard: (line: Line) => void;
  /** Once, however it ends after connecting. The lines are the whole conversation. */
  ended: (lines: Line[]) => void;
};

export const NO_MIC = "We can't hear you. Turn on the microphone for InternSignal in Settings, or choose Typed.";
/** Ask for the microphone first, before a session is made. */
export const listen = () => mic().catch(() => { throw new Error(NO_MIC); });
export const letGo = (m: MediaStream) => m.getTracks().forEach((t) => t.stop());

/** Same call as dial() in docs/account/skills.js: the phone talks to the voice service directly, on a call our server opened. */
export async function dial(m: MediaStream, limit: number, on: Hooks): Promise<Call> {
  const pc = newPeer(), ch = pc.createDataChannel('oai-events'), lines: Line[] = [];
  let t0 = 0, closed = false, ending = false, clock: ReturnType<typeof setInterval> | undefined;
  const close = () => { clearInterval(clock); letGo(m); try { pc.close(); } catch { /* already gone */ } loud.off(); };
  const send = (type: string) => { if (ch.readyState === 'open') ch.send(JSON.stringify({ type })); };
  const hang = async () => {
    if (ending) return;
    ending = true;
    if (!closed && ch.readyState === 'open') { send('session.close'); for (let i = 0; i < 20 && !closed; i++) await new Promise((r) => setTimeout(r, 100)); }
    close(); on.ended(lines.map((l) => ({ ...l, text: l.text.trim() })));
  };
  ch.addEventListener('message', (e) => {
    let d: { type?: string; delta?: string; start_ms?: number; end_ms?: number };
    try { d = JSON.parse(String((e as MessageEvent).data)); } catch { return; }
    if (d.type === 'session.started') on.started();
    const who = d.type === 'session.input_transcript.delta' ? 'S' : d.type === 'session.output_transcript.delta' ? 'I' : null;
    if (who && d.delta) {
      const last = lines[lines.length - 1], t = (d.start_ms ?? Date.now() - t0) / 1000, end = (d.end_ms ?? Date.now() - t0) / 1000;
      if (last?.who === who) { last.text += d.delta; last.end = end; } else lines.push({ who, t, end, text: d.delta });
      on.heard(lines[lines.length - 1]!);
    }
    if (d.type === 'session.closed') { closed = true; hang(); }
  });
  pc.addEventListener('track', (e) => { const x = e as RTCTrackEvent; if (x.streams[0]) play(x.streams[0]); });
  pc.addEventListener('connectionstatechange', () => { if (t0 && ['failed', 'closed'].includes(pc.connectionState)) hang(); });
  try {
    loud.on();
    m.getTracks().forEach((t) => pc.addTrack(t, m));
    await pc.setLocalDescription(await pc.createOffer({}));
    await new Promise<void>((done) => {
      if (pc.iceGatheringState === 'complete') return done();
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') done(); });
      setTimeout(done, 3000);
    });
    const { sdp } = await on.connect(pc.localDescription!.sdp);
    t0 = Date.now(); // our own clock: theirs may be set wrong
    await pc.setRemoteDescription({ type: 'answer', sdp });
  } catch (e) { ending = true; close(); throw e; }
  const stop = t0 + limit * 1000;
  clock = setInterval(() => { if (Date.now() >= stop) hang(); }, 500);
  return {
    lines, stop, hang,
    mute: (off) => { m.getAudioTracks().forEach((t) => { t.enabled = !off; }); send(`session.input_audio.${off ? 'mute' : 'unmute'}`); },
    level: async () => { let v = 0; (await pc.getStats()).forEach((r: { type: string; kind?: string; audioLevel?: number }) => { if (r.type === 'inbound-rtp' && r.kind === 'audio') v = r.audioLevel ?? 0; }); return v; },
  };
}
