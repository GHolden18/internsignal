// What a student can pick: fields of work, majors, and example positions. Loaded by /start/, /account/, /fields.html and the homepage.
// FIELDS must match fields.py (the scanner) and delivery/_shared/alert-rules.ts. Check with: python fields.py
const FIELDS = {
  // fields:start
  mechanical: "Mechanical", electrical: "Electrical", aerospace: "Aerospace", software: "Software",
  systems: "Systems & test", industrial: "Industrial", civil: "Civil", chemical: "Chemical",
  biomedical: "Biomedical", nuclear: "Nuclear", engineering: "General engineering",
  data: "Data & analytics", finance: "Finance & accounting", business: "Business & operations",
  marketing: "Marketing & communications", sales: "Sales & customer success", people: "Human resources",
  law: "Law & policy", design: "Design & creative", media: "Media & writing",
  science: "Science & research", health: "Health & medicine", education: "Education & social impact",
  environment: "Environment & agriculture", hospitality: "Hospitality, events & sports",
  // fields:end
};
const FIELD_GROUPS = [
  ["Engineering and tech", ["mechanical", "electrical", "aerospace", "software", "systems", "industrial", "civil", "chemical", "biomedical", "nuclear", "engineering", "data"]],
  ["Business", ["finance", "business", "marketing", "sales", "people"]],
  ["Creative and media", ["design", "media"]],
  ["Science and health", ["science", "health", "environment"]],
  ["People and society", ["law", "education", "hospitality"]],
];
// Major: the fields picked for you when you choose it, best fit first. "*" = one of the ones we show before you search.
const MAJORS = Object.fromEntries(`
Accounting*: finance, business
Actuarial science: finance, data
Advertising: marketing, design, media
Aerospace engineering*: aerospace, mechanical, systems, engineering
Agricultural business: environment, business, sales
Agricultural engineering: mechanical, environment, engineering
Agronomy: environment, science
Animal science: environment, science, health
Animation: design, media
Anthropology: science, education, law
Applied mathematics: data, finance, software
Architecture: design, civil
Art: design, media, education
Art history: design, education, media
Athletic training: health, hospitality
Biochemistry: science, health, chemical
Biological engineering: biomedical, chemical, science, engineering
Biology*: science, health, environment
Biomedical engineering*: biomedical, mechanical, health, engineering
Business administration*: business, finance, marketing, sales
Business analytics: data, business, finance
Chemical engineering*: chemical, industrial, science, engineering
Chemistry: science, chemical, health
Civil engineering*: civil, engineering
Classics: education, media, law
Cognitive science: science, design, data
Communications*: marketing, media, people
Computer engineering: electrical, software, engineering
Computer science*: software, data
Construction engineering: civil, engineering
Construction management: civil, business
Criminal justice: law, education
Criminology: law, science
Culinary arts: hospitality
Cybersecurity: software
Dance: media, education, hospitality
Data science: data, software
Dietetics: health, science
Early childhood education: education
Ecology: environment, science
Economics*: finance, data, business, law
Education*: education
Electrical engineering*: electrical, systems, software, engineering
Elementary education: education
Engineering management: industrial, business, engineering
Engineering physics: electrical, science, systems, engineering
English*: media, marketing, education
Entrepreneurship: business, marketing, sales
Environmental engineering: civil, environment, chemical, engineering
Environmental science: environment, science
Environmental studies: environment, law
Event management: hospitality, marketing
Exercise science: health, hospitality
Fashion design: design, marketing
Fashion merchandising: business, marketing, design
Film: media, design
Finance*: finance, business, data
Food science: science, environment, health
Forestry: environment, science
Game design: design, software
Gender studies: education, law
Genetics: science, health
Geography: environment, civil, data
Geology: science, environment
Graphic design*: design, marketing
Health administration: health, business
Health science: health, science
History: education, law, media
Hospitality management: hospitality, business
Human development: education, health
Human resources: people, business
Industrial design: design, mechanical
Industrial engineering*: industrial, systems, data, engineering
Information systems: software, data, business
Information technology: software
Interior design: design
International business: business, finance, marketing
International relations: law, business, education
Journalism: media, marketing
Kinesiology: health, hospitality
Landscape architecture: civil, design, environment
Languages: education, media, business
Liberal arts: business, marketing, education, media
Linguistics: science, media, education
Logistics: business, industrial
Management: business, people, sales
Marine biology: science, environment
Marketing*: marketing, sales, business
Materials engineering: mechanical, chemical, science, engineering
Mathematics: data, finance, software
Mechanical engineering*: mechanical, aerospace, systems, engineering
Mechatronics: mechanical, electrical, software, engineering
Medical laboratory science: health, science
Meteorology: science, environment, data
Microbiology: science, health
Music: media, education, hospitality
Music business: media, marketing, business
Neuroscience: science, health
Nonprofit management: education, business
Nuclear engineering: nuclear, mechanical, systems, engineering
Nursing*: health
Nutrition: health, science
Occupational therapy: health, education
Operations management: business, industrial
Petroleum engineering: chemical, mechanical, engineering
Pharmacy: health, science
Philosophy: law, education, media
Photography: design, media
Physical therapy: health
Physics: science, data, electrical, software
Political science*: law, education, media
Pre-law: law
Pre-med: health, science
Psychology*: health, people, science, education
Public administration: law, education, business
Public health*: health, science, law
Public policy: law, education, data
Public relations: marketing, media
Real estate: finance, business, sales
Religious studies: education
Robotics: mechanical, electrical, software, engineering
Sales: sales, marketing, business
Social work*: education, health
Sociology: education, people, science
Software engineering: software, data
Special education: education
Speech pathology: health, education
Sport management: hospitality, marketing, business
Statistics: data, finance, science
Supply chain management*: business, industrial
Sustainability: environment, business, law
Systems engineering: systems, industrial, engineering
Theater: media, design, education
Tourism: hospitality, marketing
Urban planning: civil, law, environment
UX design: design, software
Veterinary science: health, science, environment
Web development: software, design
Wildlife biology: environment, science
Writing: media, marketing
`.trim().split("\n").map(l => { const [name, f] = l.split(": "); return [name.replace("*", ""), { top: name.endsWith("*"), fields: f.split(", ") }]; }));
/** Fields for what someone typed: an exact major, or the longest major name found in it ("BS Finance and Economics" -> both). Unknown -> []. */
function fieldsForMajor(typed) {
  const plain = s => " " + s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z]+/g, " ").trim().replace(/\bsciences\b/g, "science") + " ";
  let t = plain(typed); const out = [];
  for (const [k, v] of Object.entries({ "cs": "computer science", "compsci": "computer science", "mis": "information systems", "econ": "economics", "poli sci": "political science", "hr": "human resources", "pr": "public relations", "biz": "business administration", "business": "business administration", "math": "mathematics", "comms": "communications", "communication": "communications", "ee": "electrical engineering", "me": "mechanical engineering", "bme": "biomedical engineering", "theatre": "theater", "sports management": "sport management", "teaching": "education", "bio": "biology" })) if (t.trim() === k) t = plain(v);
  for (const name of Object.keys(MAJORS).sort((a, b) => b.length - a.length)) if (t.includes(plain(name))) { t = t.replace(plain(name), " | "); out.push(...MAJORS[name].fields); }
  if (!out.length && t.trim().length > 3) for (const name of Object.keys(MAJORS)) if (plain(name).startsWith(" " + t.trim())) out.push(...MAJORS[name].fields);
  return out.length ? [...new Set(out)].slice(0, 6) : / engineer(ing)? /.test(t) ? ["engineering", "mechanical", "systems", "industrial"] : [];
}
const POSITIONS = {
  mechanical: ["Mechanical design", "Manufacturing", "Robotics", "Thermal"], electrical: ["Circuit design", "Embedded hardware", "Power systems", "Chip design"],
  aerospace: ["Propulsion", "Structures", "Flight test", "Guidance and controls"], software: ["Software engineer", "Web developer", "Machine learning", "Cybersecurity", "IT support"],
  systems: ["Test engineer", "Systems engineer", "Reliability"], industrial: ["Process improvement", "Production", "Supply chain"],
  civil: ["Structural", "Transportation", "Construction", "Water resources"], chemical: ["Process engineer", "Battery", "Formulation"],
  biomedical: ["Medical devices", "Bioprocess", "Bioinformatics"], nuclear: ["Reactor engineering", "Fusion", "Radiation safety"], engineering: ["Field engineer", "Project engineer"],
  data: ["Data analyst", "Data scientist", "Quantitative research", "Business intelligence"], finance: ["Accounting", "Investment banking", "Financial analyst", "Tax", "Audit", "Trading"],
  business: ["Business analyst", "Consulting", "Product management", "Project management", "Operations", "Procurement"], marketing: ["Social media", "Brand marketing", "Public relations", "Content", "Growth marketing"],
  sales: ["Sales development", "Account management", "Customer success"], people: ["Recruiting", "People operations", "Learning and development"],
  law: ["Legal", "Public policy", "Government affairs", "Compliance"], design: ["Graphic design", "Product design", "UX research", "Video", "Interior design", "Animation"],
  media: ["Journalism", "Editorial", "Production", "Copywriting", "Music"], science: ["Lab research", "Biology research", "Chemistry", "Economics research"],
  health: ["Clinical research", "Public health", "Patient care", "Pharmacy", "Counseling"], education: ["Teaching", "Nonprofit programs", "Social work", "Fundraising", "Museum"],
  environment: ["Sustainability", "Agronomy", "Conservation", "Environmental health and safety"], hospitality: ["Event planning", "Hotel operations", "Sports operations", "Food and beverage"],
};
