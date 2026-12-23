export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomToken(bytes = 32): string {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Verify a Stripe-Signature header (v1 HMAC-SHA256) against the raw body. */
export async function verifyStripe(body: string, header: string | null, secret: string, toleranceSec = 300, nowSec = Math.floor(Date.now() / 1000)): Promise<boolean> {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !sigs.length) return false;
  if (Math.abs(nowSec - Number(t)) > toleranceSec) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return sigs.some((s) => timingSafeEqual(s, hex));
}

/** Length of the free week that starts at checkout. Must match the trial set on the Stripe payment link. */
export const TRIAL_DAYS = 7;
type Session = { mode?: string | null; payment_status?: string | null; client_reference_id?: string | null; amount_subtotal?: number | null };
/** A subscription checkout with nothing due today: the free week. Stripe can call that "paid" ($0.00) as well as "no_payment_required". */
export const isTrial = (s: Session) => s.mode === "subscription" && (s.payment_status === "no_payment_required" || (s.payment_status === "paid" && s.amount_subtotal === 0));
/** The signup pop-up sends "<source>__f_mechanical-aerospace" (or "__f_all") to Stripe. Returns "mechanical,aerospace", or null if no fields came along. */
export const picksFromRef = (ref?: string | null) => (ref?.includes("__f_") ? ref.split("__f_").pop()!.replaceAll("-", ",") : null);

/** The /start/ page adds "__d_<draft id>" ahead of the fields, so a payment can find the answers typed before it. */
export const draftFromRef = (ref?: string | null) => ref?.match(/__d_([a-f0-9]{32})__f_/)?.[1] ?? null;

/** Which product a Checkout Session bought: payment-link metadata first, then the amount. */
export function productOf(session: Session & { metadata?: Record<string, string> | null; amount_total?: number | null; amount_subtotal?: number | null }): string | null {
  const m = session.metadata?.product;
  if (m && ["playbook", "bundle", "season", "monthly"].includes(m)) return m;
  if (isTrial(session)) return "monthly"; // our only subscription; a free week has no amount to match
  // Match on the pre-tax subtotal, since sales tax can change the total.
  const byAmount: Record<number, string> = { 2900: "playbook", 3900: "bundle", 1900: "season", 999: "monthly" };
  for (const a of [session.amount_subtotal, session.amount_total]) if (a != null && byAmount[a]) return byAmount[a];
  return null;
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
