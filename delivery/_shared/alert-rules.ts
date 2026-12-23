// Pure rules for instant alerts: which fields a student picked, and the free first week. No network.

export const WEEK_DAYS = 7;
export const WEEK_NOTICE_DAYS = 2;      // the "keep your alerts" email goes out this long before the week ends
export const WEEK_TAG = "free-week";
/** Tags that already turn instant alerts on. Anyone with one doesn't need a free week. */
export const OTHER_ALERT_TAGS = ["paid-season", "referral-month", "club-month"];

/** Fields a student can pick. Keys match the scanner's field tags; Buttondown tag = "f-" + key. */
export const FIELDS: Record<string, string> = {
  mechanical: "Mechanical", electrical: "Electrical", aerospace: "Aerospace", software: "Software",
  systems: "Systems & test", industrial: "Industrial", civil: "Civil", chemical: "Chemical",
  biomedical: "Biomedical", nuclear: "Nuclear", engineering: "General (any major)",
};

/** "mechanical,aerospace" or ["mechanical", ...] -> known fields only, no repeats. Empty = every field. */
export function parsePicks(raw: unknown): string[] {
  const parts = (Array.isArray(raw) ? raw : String(raw ?? "").split(",")).map((x) => String(x).trim().toLowerCase());
  return Object.keys(FIELDS).filter((f) => parts.includes(f));
}
export const picksFromTags = (tags: string[]) => Object.keys(FIELDS).filter((f) => tags.includes(`f-${f}`));
/** Replace someone's field tags, leaving every other tag alone. */
export const withPicks = (tags: string[], picks: string[]) => [...tags.filter((t) => !t.startsWith("f-")), ...picks.map((f) => `f-${f}`)];
export const picksText = (picks: string[]) => (picks.length ? picks.map((f) => FIELDS[f]).join(", ") : "every engineering field");

/** Buttondown subscriber ids are long random strings, so a link that carries one is private to its owner.
 *  Never accept an email address here: Buttondown's API would happily look one up. */
export const validSubId = (s: string) => /^[A-Za-z0-9_-]{20,64}$/.test(s);
