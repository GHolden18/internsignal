// Copies the website's drawings (docs/art, made by art.py) into src/art.ts. After art.py runs: node art.js
const fs = require('fs'), path = require('path');
const from = path.join(__dirname, '..', 'docs', 'art');
const USED = ['hero-desk', 'hero-door', 'hero-interview', 'hero-playbook',
  'wide-all', 'wide-book', 'wide-business', 'wide-company', 'wide-creative', 'wide-desk', 'wide-engineering', 'wide-interview', 'wide-mail', 'wide-me', 'wide-people', 'wide-quiet', 'wide-science',
  ...fs.readdirSync(from).filter((f) => f.startsWith('t-')).map((f) => f.slice(0, -4))]; // the playbook can use any small one
const clean = (s) => s.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/ (class|xmlns|style)="[^"]*"/g, '').replace(/>\s+</g, '><').trim(); // the app shows them still
const out = USED.map((n) => `  '${n}': ${JSON.stringify(clean(fs.readFileSync(path.join(from, `${n}.svg`), 'utf8'))).replace(/\\"/g, '"').replace(/^"|"$/g, "'")},`).join('\n');
if (/<(?!\/?(svg|g|path|rect|circle|ellipse|clipPath|defs)\b)/.test(out.replace(/^.*?: '/gm, ''))) throw new Error('A drawing uses something the app has not been checked with.');
fs.writeFileSync(path.join(__dirname, 'src', 'art.ts'), `// Made by art.js from docs/art. Don't edit by hand.\nexport const ART = {\n${out}\n} as const;\nexport type ArtName = keyof typeof ART;\n`);
console.log(`${USED.length} drawings, ${Math.round(fs.statSync(path.join(__dirname, 'src', 'art.ts')).size / 1024)} KB`);
