// The mailing address and opt-out line that US law (CAN-SPAM) wants on marketing email.
// The address lives in public.mail_settings, never in this public repo.
// People who asked us to stop are in public.email_optouts (lowercase email).

export type Email = { subject: string; html: string; text: string };
type Db = { from: (table: string) => any };
const BRAND = "InternSignal by Calstead Studios";
export const STOP_SUBSCRIBER = `Don't want these emails? Reply "unsubscribe" and we'll stop.`;
export const STOP_OUTREACH = `Don't want to hear from us? Reply "no thanks" and we won't email you again.`;

/** Our mailing address, or null (after logging) when it can't be read. */
export async function postalAddress(db: Db): Promise<string | null> {
  const { data, error } = await db.from("mail_settings").select("postal_address").eq("id", 1).maybeSingle();
  if (error || !data?.postal_address) { console.error("mail_settings: no postal address", error); return null; }
  return data.postal_address;
}
/** True, false, or "error" when we can't tell. Don't send on "error". */
export async function optedOut(db: Db, to: string): Promise<boolean | "error"> {
  const { data, error } = await db.from("email_optouts").select("email").eq("email", to.trim().toLowerCase()).maybeSingle();
  if (error) { console.error("email_optouts", error); return "error"; }
  return !!data;
}
/** Adds the address and opt-out to an email whose HTML ends with the brand line. */
export function withFooter(e: Email, address: string): Email {
  if (!e.html.includes(`${BRAND}</p>`)) throw new Error("email has no brand line to add the address to");
  return {
    subject: e.subject,
    text: `${e.text}\n\n--\n${BRAND}\n${address}\n${STOP_SUBSCRIBER}`,
    html: e.html.replace(`${BRAND}</p>`, () => `${BRAND}<br>${address}<br>${STOP_SUBSCRIBER}</p>`),
  };
}
/** The email with its footer, "optout" if they asked us to stop, or "error" (try again later). */
export async function readyToSend(db: Db, to: string, e: Email): Promise<Email | "optout" | "error"> {
  const out = await optedOut(db, to);
  if (out) return out === "error" ? "error" : "optout";
  const address = await postalAddress(db);
  return address ? withFooter(e, address) : "error";
}
