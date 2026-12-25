// Just enough HTML for the playbook: our own chapters, written by playbook.py. Tags it doesn't know keep their text.
export type Node = string | { tag: string; at: Record<string, string>; kids: Node[] };
export type El = Exclude<Node, string>;
const VOID = ['img', 'br', 'hr', 'input'], NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', middot: '·', ndash: '–', rarr: '→' };
const decode = (s: string) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, k: string) => (k[0] === '#' ? String.fromCodePoint(/^#x/i.test(k) ? parseInt(k.slice(2), 16) : +k.slice(1)) : NAMED[k] ?? all));

export function parse(html: string): Node[] {
  const root: El = { tag: '', at: {}, kids: [] }, open = [root];
  for (const [, comment, close, tag, attrs, words] of html.matchAll(/(<!--[\s\S]*?-->)|<(\/?)([a-z][a-z0-9]*)((?:[^>"]|"[^"]*")*)>|([^<]+)/gi)) {
    if (comment) continue;
    const top = open[open.length - 1]!;
    if (words !== undefined) { top.kids.push(decode(words.replace(/\s+/g, ' '))); continue; }
    const name = tag!.toLowerCase();
    if (close) { const i = open.map((e) => e.tag).lastIndexOf(name); if (i > 0) open.length = i; continue; }
    const el: El = { tag: name, at: {}, kids: [] };
    for (const [, k, v] of attrs!.matchAll(/([\w-]+)="([^"]*)"/g)) el.at[k!] = decode(v!);
    top.kids.push(el);
    if (!VOID.includes(name)) open.push(el);
  }
  return root.kids;
}
export const text = (n: Node): string => (typeof n === 'string' ? n : n.kids.map(text).join(''));
export const find = (n: Node, tag: string): El | null => {
  if (typeof n === 'string') return null;
  if (n.tag === tag) return n;
  for (const k of n.kids) { const hit = find(k, tag); if (hit) return hit; }
  return null;
};

export type Chapter = { id: string; title: string; body: Node[] };
/** Each h2 starts a chapter. */
export function chapters(html: string): Chapter[] {
  const out: Chapter[] = [];
  for (const n of parse(html)) {
    if (typeof n !== 'string' && n.tag === 'h2') out.push({ id: n.at.id ?? '', title: text(n).trim(), body: [] });
    else out[out.length - 1]?.body.push(n);
  }
  return out;
}
