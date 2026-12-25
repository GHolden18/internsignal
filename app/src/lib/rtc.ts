import InCallManager from 'react-native-incall-manager';
import { mediaDevices, RTCPeerConnection } from 'react-native-webrtc';

// The iPhone's own call audio. rtc.web.ts is the browser stand-in, and both look like the browser's to voice.ts.
export const newPeer = () => new RTCPeerConnection() as unknown as globalThis.RTCPeerConnection;
export const mic = () => mediaDevices.getUserMedia({ audio: true, video: false }) as unknown as Promise<MediaStream>;
/** Out of the speaker, or headphones when they're in, with the screen kept on. */
export const loud = {
  on: () => { InCallManager.start({ media: 'video', auto: true }); InCallManager.setKeepScreenOn(true); },
  off: () => { InCallManager.setKeepScreenOn(false); InCallManager.stop(); },
};
/** Their voice plays by itself on a phone. */
export const play = (_: MediaStream) => {};
