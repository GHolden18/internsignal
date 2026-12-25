import { StyleSheet } from 'react-native';

// Same colors and type as the website (docs/site.css, docs/account/index.html).
export const c = {
  ink: '#0b1a33', muted: '#475569', soft: '#5f6f86', line: '#dbe3ed', edge: '#8492a8', bg: '#ffffff', card: '#ffffff',
  accent: '#1b66dc', room: '#1c4b96', sky: '#bcd6ff', tint: '#eef4ff', tintEdge: '#9cc0fb', on: '#dbe7fd', onInk: '#0b3d91',
  sun: '#ffd15c', warm: '#ffd98a', night: '#07132b', navy: '#0e2a57',
  good: '#0a7a3e', warn: '#7a4b00', bad: '#b42318',
};
// Custom fonts carry their own weight, so never set fontWeight with these.
export const f = { body: 'Inter_400Regular', medium: 'Inter_500Medium', bold: 'Inter_600SemiBold', heavy: 'Inter_700Bold', head: 'InterTight_800ExtraBold' };

export const type = StyleSheet.create({
  hero: { fontFamily: f.head, fontSize: 40, lineHeight: 41, letterSpacing: -1.7, color: '#fff' },
  h2: { fontFamily: f.head, fontSize: 30, lineHeight: 33, letterSpacing: -1.1, color: c.ink },
  h3: { fontFamily: f.head, fontSize: 21, lineHeight: 25, letterSpacing: -0.5, color: c.ink },
  body: { fontFamily: f.body, fontSize: 16, lineHeight: 24, color: c.ink },
  small: { fontFamily: f.body, fontSize: 14.5, lineHeight: 21, color: c.muted },
  label: { fontFamily: f.heavy, fontSize: 16, lineHeight: 22, color: c.ink },
});
// Field tags, from .t-* in docs/site.css.
export const TAGS: Record<string, [string, string]> = {
  coop: ['#1f6feb', '#fff'],
  term: ['#dbe7fd', '#0b3d91'],
  aerospace: ['#e0ecff', '#1747a6'],
  mechanical: ['#fdeedc', '#8a4b0f'],
  electrical: ['#fef6c8', '#7a5d00'],
  software: ['#e6f6ee', '#146c43'],
  systems: ['#efe8fd', '#5b34b0'],
  industrial: ['#e2f3f5', '#0e6470'],
  civil: ['#f1eee9', '#5c4a33'],
  chemical: ['#fde8ef', '#8f1d48'],
  biomedical: ['#fde9e7', '#912018'],
  nuclear: ['#e9f5d8', '#3f6212'],
  engineering: ['#e8edf5', '#0f172a'],
  data: ['#e3f0fb', '#0b4f82'],
  finance: ['#e4f5e9', '#14612f'],
  business: ['#eceaf8', '#40338f'],
  marketing: ['#fde8f4', '#8c1a5c'],
  sales: ['#fff0df', '#84420a'],
  people: ['#f3e9fb', '#6a2a96'],
  law: ['#eceff3', '#33415c'],
  design: ['#ffe9ec', '#97203a'],
  media: ['#e7ecff', '#2c3fa0'],
  science: ['#def4f1', '#0c5c52'],
  health: ['#fde9e7', '#912018'],
  education: ['#fdf3d3', '#6f5200'],
  environment: ['#e9f5d8', '#3f6212'],
  hospitality: ['#f8ebe0', '#7a3d12'],
};
