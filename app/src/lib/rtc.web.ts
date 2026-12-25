// The browser stand-in for rtc.ts, for previews and tests.
export const newPeer = () => new RTCPeerConnection();
export const mic = () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
let player: HTMLAudioElement | null = null;
export const loud = { on: () => { player = new Audio(); player.autoplay = true; }, off: () => { player?.pause(); player = null; } };
export const play = (stream: MediaStream) => { if (player) player.srcObject = stream; };
