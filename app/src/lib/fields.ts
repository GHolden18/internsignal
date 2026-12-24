// Copied from docs/majors.js. Must match fields.py: check with python fields.py (from the repo root).
export const FIELDS: Record<string, string> = {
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
export const FIELD_GROUPS: [string, string[]][] = [
  ["Engineering and tech", ["mechanical", "electrical", "aerospace", "software", "systems", "industrial", "civil", "chemical", "biomedical", "nuclear", "engineering", "data"]],
  ["Business", ["finance", "business", "marketing", "sales", "people"]],
  ["Creative and media", ["design", "media"]],
  ["Science and health", ["science", "health", "environment"]],
  ["People and society", ["law", "education", "hospitality"]],
];
