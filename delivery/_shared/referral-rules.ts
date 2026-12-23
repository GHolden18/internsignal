// Pure rules for the InternSignal invite program (no network), so they can be tested alone.

export const NEEDED = 3;          // verified friends needed for the reward
export const REWARD_DAYS = 30;    // length of the free instant-alerts month
export const PENDING_DAYS = 14;   // a friend has this long to confirm their email
export const ENDING_NOTICE_DAYS = 3;

/** Lowercase, trim, and drop a "+tag" so one inbox can't count twice. */
export function normEmail(raw: string): string {
  const e = String(raw ?? "").trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  const local = e.slice(0, at).split("+")[0];
  return `${local}@${e.slice(at + 1)}`;
}

export function validEmail(e: string): boolean {
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

/** A school email: a US college address ending in .edu (subdomains like cs.school.edu count). */
export function isStudentEmail(e: string): boolean {
  const domain = e.slice(e.lastIndexOf("@") + 1);
  return /(^|\.)[a-z0-9-]+\.edu$/.test(domain);
}

/** Buttondown codes are six letters, e.g. "feiojk". Accept a little wider, nothing odd. */
export function validCode(c: string): boolean {
  return /^[a-z0-9]{4,16}$/i.test(String(c ?? ""));
}

/** Buttondown subscriber types that mean "confirmed and receiving email". */
export const CONFIRMED = new Set(["regular", "premium", "gifted", "trialed"]);
/** Types that mean this signup will never become real. */
export const DEAD = new Set(["blocked", "complained", "removed", "undeliverable", "unsubscribed", "churned"]);

export type Pending = { status: string; created_at: string; friend_type?: string };

/** What should happen to a pending friend, given their Buttondown type now. */
export function judgeFriend(friendType: string | null, createdAt: string, now = Date.now()): "counted" | "dead" | "expired" | "wait" {
  if (friendType && CONFIRMED.has(friendType)) return "counted";
  if (friendType && DEAD.has(friendType)) return "dead";
  // null = not in Buttondown (yet): the friend signs up through the normal form right after the invite
  // is recorded, so give them the same window to appear and confirm.
  if (now - Date.parse(createdAt) > PENDING_DAYS * 864e5) return "expired";
  return "wait";
}

/** The same day next month, or the month's last day when it's shorter (Jan 31 -> Feb 28). Takes and returns Unix seconds. */
export function plusMonth(sec: number): number {
  const d = new Date(sec * 1000), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return Math.floor(d.getTime() / 1000);
}

export const inviteLink = (code: string, src: string) => `https://internsignal.com/?ref=${code.toLowerCase()}&src=${src}`;
export const progressLink = (code: string) => `https://internsignal.com/invite.html?ref=${code.toLowerCase()}`;

export function addDays(iso: string | number, days: number): string {
  return new Date(new Date(iso).getTime() + days * 864e5).toISOString();
}
