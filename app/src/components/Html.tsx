import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ART, type ArtName } from '../art';
import { SITE } from '../lib/api';
import { find, text, type El, type Node } from '../lib/html';
import { c, f, type } from '../theme';
import { Button, Pic } from './ui';

type Ways = { open: (id: string) => void; /** Fills in their details in a template. */ fill: (s: string) => string };
const BLOCKS = ['p', 'h3', 'ul', 'ol', 'li', 'blockquote', 'div', 'table', 'img', 'h2', 'h4'];
const isBlock = (n: Node) => typeof n !== 'string' && BLOCKS.includes(n.tag);

export function CopyButton({ title = 'Copy', get }: { title?: string; get: () => string }) {
  const [done, setDone] = useState(false);
  return <Button small look="line" title={done ? 'Copied' : title} onPress={async () => { await Clipboard.setStringAsync(get()).catch(() => {}); setDone(true); setTimeout(() => setDone(false), 2000); }} />;
}

function inline(kids: Node[], w: Ways): ReactNode[] {
  return kids.map((n, i) => {
    if (typeof n === 'string') return n;
    const inside = inline(n.kids, w), href = n.at.href;
    if (n.tag === 'br') return '\n';
    if (n.tag === 'a' && href) return <Text key={i} accessibilityRole="link" style={s.link} onPress={() => (href[0] === '#' ? w.open(href.slice(1)) : WebBrowser.openBrowserAsync(href[0] === '/' ? SITE + href : href).catch(() => {}))}>{inside}</Text>;
    if (n.tag === 'strong' || n.tag === 'b' || n.at.class === 'pill') return <Text key={i} style={{ fontFamily: f.heavy }}>{inside}</Text>;
    if (n.at.class === 'h3n') return <Text key={i} style={s.aside}>{inside}</Text>;
    return <Text key={i}>{inside}</Text>;
  });
}

/** A chapter's blocks. Loose words between blocks become a paragraph. */
export function Blocks({ kids, w, tight }: { kids: Node[]; w: Ways; tight?: boolean }) {
  const out: ReactNode[] = [];
  let run: Node[] = [];
  const flush = () => { if (run.some((n) => text(n).trim())) out.push(<Text key={`r${out.length}`} style={type.body}>{inline(run, w)}</Text>); run = []; };
  for (const n of kids) { if (isBlock(n)) { flush(); out.push(<Block key={out.length} n={n as El} w={w} />); } else run.push(n); }
  flush();
  return <View style={{ gap: tight ? 6 : 14 }}>{out}</View>;
}

function Block({ n, w }: { n: El; w: Ways }) {
  const kind = n.at.class ?? '', pic = n.tag !== 'table' && find(n, 'img');
  if (pic && !text(n).trim()) {
    const name = pic.at.src?.match(/([\w-]+)\.svg$/)?.[1];
    return name && name in ART ? <Pic name={name as ArtName} width={180} /> : null;
  }
  switch (n.tag) {
    case 'h2': case 'h3': case 'h4': return <Text style={[type.h3, { marginTop: 8 }]} accessibilityRole="header">{inline(n.kids, w)}</Text>;
    case 'ul': case 'ol': return (
      <View style={{ gap: 9 }}>
        {n.kids.filter((k): k is El => typeof k !== 'string').map((li, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
            <Text style={[type.body, s.mark, kind === 'check' && { color: c.accent, fontFamily: f.heavy }]}>{n.tag === 'ol' ? `${i + 1}.` : kind === 'check' ? '✓' : '•'}</Text>
            <View style={{ flex: 1 }}><Blocks kids={li.kids} w={w} tight /></View>
          </View>
        ))}
      </View>
    );
    case 'blockquote': return kind === 'tpl' ? <Template n={n} w={w} /> : <View style={[s.box, { borderWidth: 2, borderColor: c.line }]}><Blocks kids={n.kids} w={w} tight /></View>;
    case 'table': return <Table n={n} w={w} />;
    case 'div': return kind === 'worked' ? <View style={[s.box, { backgroundColor: c.warm }]}><Blocks kids={n.kids} w={w} /></View> : <Blocks kids={n.kids} w={w} />;
    default: return n.kids.some(isBlock) ? <Blocks kids={n.kids} w={w} /> : text(n).trim() ? <Text style={type.body}>{inline(n.kids, w)}</Text> : null;
  }
}

/** A message template, with their school, major and year already in it. */
function Template({ n, w }: { n: El; w: Ways }) {
  const parts = n.kids.map((k) => text(k).trim()).filter(Boolean), copy = /\[Name\]/.test(text(n));
  const all = parts.map((p) => (copy ? w.fill(p) : p));
  return (
    <View style={[s.box, { backgroundColor: c.tint, gap: 10 }]}>
      {all.map((p, i) => <Text key={i} style={type.body} selectable>{p}</Text>)}
      {copy ? <View style={{ flexDirection: 'row' }}><CopyButton get={() => all.join('\n\n')} /></View> : null}
    </View>
  );
}

/** A phone is too narrow for columns: each row is its own card, with the column names inside. */
function Table({ n, w }: { n: El; w: Ways }) {
  const rows: El[][] = [];
  const walk = (e: El) => { for (const k of e.kids) if (typeof k !== 'string') { if (k.tag === 'tr') rows.push(k.kids.filter((x): x is El => typeof x !== 'string')); else walk(k); } };
  walk(n);
  const heads = rows[0]?.every((x) => x.tag === 'th') ? rows.shift()!.map((x) => text(x).trim()) : [];
  return (
    <View style={{ gap: 10 }}>
      {rows.map((r, i) => (
        <View key={i} style={[s.box, { borderWidth: 2, borderColor: c.line, gap: 6 }]}>
          {r.map((cell, j) => (text(cell).trim() ? <Text key={j} style={type.body}>{heads[j] ? <Text style={{ fontFamily: f.heavy }}>{heads[j]}: </Text> : null}{inline(cell.kids.flatMap((k) => (typeof k !== 'string' && k.tag === 'p' ? [...k.kids, ' '] : [k])), w)}</Text> : null))}
        </View>
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  link: { color: c.accent, textDecorationLine: 'underline', fontFamily: f.bold },
  aside: { fontFamily: f.body, fontSize: 15, letterSpacing: 0, color: c.muted },
  mark: { minWidth: 18 },
  box: { borderRadius: 16, padding: 15 },
});
