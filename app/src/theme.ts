import { StyleSheet } from 'react-native';

// Same colors and type as internsignal.com/account/ (docs/account/index.html).
export const c = {
  ink: '#0f172a', muted: '#475569', soft: '#5f6f86', line: '#e2e8f0', edge: '#b6c2d2', bg: '#f7f8fa', card: '#ffffff',
  accent: '#1b66dc', tint: '#eef4ff', tintEdge: '#9cc0fb', night: '#07090d', onNight: '#eef2f8', onNightSoft: '#c8d3e3',
  good: '#0a7a3e', warn: '#7a4b00', bad: '#b42318',
};
// Custom fonts carry their own weight, so never set fontWeight with these.
export const f = { body: 'Inter_400Regular', medium: 'Inter_500Medium', bold: 'Inter_600SemiBold', head: 'InterTight_700Bold' };

export const type = StyleSheet.create({
  hero: { fontFamily: f.head, fontSize: 40, lineHeight: 42, letterSpacing: -1.6, color: c.onNight },
  h2: { fontFamily: f.head, fontSize: 24, lineHeight: 28, letterSpacing: -0.6, color: c.ink },
  h3: { fontFamily: f.head, fontSize: 20, lineHeight: 24, letterSpacing: -0.4, color: c.ink },
  body: { fontFamily: f.body, fontSize: 16, lineHeight: 23, color: c.ink },
  small: { fontFamily: f.body, fontSize: 14, lineHeight: 20, color: c.muted },
  label: { fontFamily: f.bold, fontSize: 15, lineHeight: 20, color: c.ink },
});
