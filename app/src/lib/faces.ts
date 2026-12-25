// The practice partners, drawn. Copied from docs/account/skills.js, so Dana looks like Dana in both places.
type Look = [skin: string, hair: string, long: number];
const LOOKS: Look[] = [["#c98a5e", "#1d1512", 1], ["#8d5a3b", "#140d0a", 0], ["#b97a4d", "#1d1512", 1], ["#f0c19c", "#6b3a1e", 1], ["#f0c19c", "#6b3a1e", 0], ["#e6b088", "#3a2114", 0], ["#8d5a3b", "#140d0a", 1], ["#c98a5e", "#1d1512", 0]];
const PEOPLE = ["Dana", "Marcus", "Priya", "Elena", "Sam", "Theo", "Grace", "Omar"]; // same names as delivery/_shared/practice-rules.ts
const look = (name: string) => LOOKS[Math.max(0, PEOPLE.indexOf(name))]!;
const CITY = [[300,33,82,0],[333,49,94,1],[382,30,55,0],[412,26,95,2],[438,35,51,0],[473,42,112,1],[515,34,66,0],[549,34,71,0],[583,52,77,1],[635,32,65,1],[667,35,91,0],[702,8,121,1]];
const person = (x: number, y: number, s: number, [skin, hair, long]: Look, top: string) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-112 190C-112 104-72 78-26 70H26C72 78 112 104 112 190z" fill="${top}"/><path d="M-20 36V74C-14 92 14 92 20 74V36z" fill="${skin}"/><path d="M-20 48C-10 60 10 60 20 48V58C8 70-8 70-20 58z" opacity=".14"/><ellipse cy="4" rx="39" ry="46" fill="${skin}"/><path d="${long ? "M-46 34C-62-66 62-66 46 34C44 40 34 40 34 30C38-6 24-24 0-26C-24-24-38-6-34 30C-34 40-44 40-46 34z" : "M-43-8C-48-60 48-62 43-8C36-26 18-34-8-32C-26-30-38-22-43-8z"}" fill="${hair}"/><circle cx="-14" cy="4" r="3.6" fill="#10203c"/><circle cx="14" cy="4" r="3.6" fill="#10203c"/><path d="M-11 24Q0 33 11 24" fill="none" stroke="#10203c" stroke-width="3.4" stroke-linecap="round"/></g>`;

/** A round portrait. */
export const face = (name: string) => `<svg viewBox="-60 -62 120 120"><circle r="60" cy="-2" fill="#bcd6ff"/>${person(0, 0, 0.8, look(name), '#1b66dc')}</svg>`;
/** Across the desk, over a spoken session. */
export const desk = (name: string) => {
  const who = look(name);
  return `<svg viewBox="-128 90 1160 335" preserveAspectRatio="xMidYMax slice"><path d="M-520 0H1180V404H-520z" fill="#ffd98a"/><circle cx="760" cy="170" r="42" fill="#fff3d0"/>${[-530, -120, 290, 700].map(at => CITY.map(([x, w, h, c]) => `<rect x="${x + at}" y="${404 - h * 1.5}" width="${w}" height="${h * 1.5}" fill="${["#e9a94e", "#dd9440", "#f0b860"][c]}"/>`).join("")).join("")}<path d="M-28 0v404M212 0v404M692 0v404M932 0v404M-520 128H1180" stroke="#0e2a57" stroke-width="7"/>
    ${person(452, 206, 1.28, who, "#0e2a57")}<path d="M417 296L452 416L487 296C470 324 434 324 417 296z" fill="#fff"/><path d="M419 293L392 305L403 344L388 354L452 449V416zM485 293L512 305L501 344L516 354L452 449V416z" fill="#2a5fb4"/><path d="M-520 404H1180v116H-520z" fill="#0e2a57"/><path d="M-520 404H1180v12H-520z" fill="#c4d2e6"/>
    <rect x="526" y="370" width="112" height="9" rx="4" fill="#dbe4f1" transform="rotate(-3 580 374)"/><rect x="534" y="384" width="112" height="20" rx="4" fill="#fff"/><path d="M664 360h48v44h-48z" fill="#fff"/><path d="M712 370h11a11 11 0 0 1 0 23h-11" fill="none" stroke="#fff" stroke-width="7"/><path d="M679 348q-8-12 0-22M697 348q-8-12 0-22" fill="none" stroke="#dbe4f1" stroke-width="5" stroke-linecap="round"/></svg>`;
};
