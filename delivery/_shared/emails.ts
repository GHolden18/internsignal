// The one email a buyer gets, by product. Shared by the webhook and the preview script.
import { inviteLink, progressLink } from "./referral-rules.ts";
import { esc } from "./util.ts";

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/Chicago" });
const FOOT = "InternSignal by Calstead Studios · internsignal.com";

const NAMES: Record<string, string> = { playbook: "The Internship Playbook", bundle: "Playbook + season of alerts", season: "Season of instant alerts", monthly: "Instant alerts, $9.99 a month" };
/** Forwards to the Stripe customer portal (docs/billing). Emails link to our own domain because
 *  links to a different domain than the sender's look like phishing to school mail filters. */
export const PORTAL = "https://internsignal.com/billing/";

export function buyerEmail(product: string, link: string | null, linkDays = 7, code?: string) {
  if (product === "monthly") return monthlyEmail(code);
  const subject = product === "playbook" ? "Your Internship Playbook download"
    : product === "bundle" ? "Your InternSignal bundle: playbook + alerts"
    : "Your InternSignal season pass is on";
  const heading = product === "season" ? "Your instant alerts are on." : "Your Internship Playbook is ready.";
  const parts: string[] = [];
  const text: string[] = [heading, ""];
  if (link) {
    parts.push(`<p style="margin:0 0 16px">Thanks for buying. Download your copy below. The link works for ${linkDays} days, so save the PDF somewhere you'll find it.</p>
<p style="margin:24px 0"><a href="${esc(link)}" style="background:#1F6FEB;color:#fff;text-decoration:none;padding:14px 22px;border-radius:8px;font-weight:600;display:inline-block">Download the playbook</a></p>
<p style="margin:0 0 16px;color:#5b6475;font-size:14px">Your copy is licensed to you and marked with your email. Please don't share or repost it.</p>`);
    text.push(`Download (works for ${linkDays} days): ${link}`, "", "Your copy is licensed to you and marked with your email. Please don't share or repost it.", "");
  }
  if (product !== "playbook") {
    const intro = product === "season" ? "Thanks for buying. " : "";
    parts.push(`<div style="margin:0 0 16px;padding:16px;border-left:3px solid #1F6FEB;background:#eef4ff;border-radius:6px">
<p style="margin:0 0 6px;font-weight:600">${product === "bundle" ? "Your season of instant alerts is on too." : "Season of instant alerts"}</p>
<p style="margin:0">${intro}When a new engineering internship or co-op opens at a company we track, we'll email this address. No confirmation step needed. Your pass covers this recruiting season, with no auto-renewal.</p></div>
<p style="margin:0 0 16px;color:#5b6475;font-size:14px">Watch for emails from InternSignal, and add the sender to your contacts so alerts don't land in spam.</p>`);
    text.push(product === "bundle" ? "Your season of instant alerts is on too." : "Your season of instant alerts is on.",
      "When a new engineering internship or co-op opens at a company we track, we'll email this address. No confirmation step needed. No auto-renewal.", "");
  }
  text.push("Questions? Reply to this email.", "", "InternSignal by Calstead Studios · internsignal.com");
  const html = `<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:Inter,Arial,sans-serif;color:#0b1220">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-weight:700;font-size:18px;margin:0 0 24px"><span style="color:#1F6FEB">&#9679;</span> InternSignal</p>
<h1 style="font-size:24px;margin:0 0 12px">${heading}</h1>
${parts.join("\n")}
<p style="margin:0;color:#5b6475;font-size:14px">Questions or a broken link? Just reply to this email.</p>
<p style="margin:24px 0 0;color:#8a93a3;font-size:12px">You bought: ${NAMES[product] ?? product}. All sales final.<br>InternSignal by Calstead Studios · internsignal.com</p>
</div></body></html>`;
  return { subject, html, text: text.join("\n") };
}

function shell(heading: string, inner: string, bought: string | null) {
  return `<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:Inter,Arial,sans-serif;color:#0b1220">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-weight:700;font-size:18px;margin:0 0 24px"><span style="color:#1F6FEB">&#9679;</span> InternSignal</p>
<h1 style="font-size:24px;margin:0 0 12px">${heading}</h1>
${inner}
<p style="margin:0;color:#5b6475;font-size:14px">Questions? Just reply to this email.</p>
<p style="margin:24px 0 0;color:#8a93a3;font-size:12px">${bought ? `You bought: ${bought}. All sales final.<br>` : ""}InternSignal by Calstead Studios · internsignal.com</p>
</div></body></html>`;
}

/** "Invite 3 friends" block with the buyer's own link. Nothing when the invite program is off or there's no code. */
const invite = (code: string | undefined, src: string) => code ? {
  html: `<div style="margin:0 0 16px;padding:16px;border:1px solid #dbe3ef;background:#fff;border-radius:6px">
<p style="margin:0 0 6px;font-weight:600">Invite 3 friends and your next month is on us</p>
<p style="margin:0 0 10px">When 3 engineering students join with your link, using their school email, and confirm, we move your next charge back a month.</p>
<p style="margin:0 0 4px;color:#5b6475;font-size:14px">Your invite link</p>
<p style="margin:0 0 10px"><a href="${esc(inviteLink(code, src))}" style="font-family:Menlo,Consolas,monospace;color:#1F6FEB">internsignal.com/?ref=${code.toLowerCase()}</a></p>
<p style="margin:0"><a href="${progressLink(code)}" style="color:#1F6FEB">See who's joined</a></p></div>
`,
  text: ["Invite 3 friends and your next month is on us. When 3 engineering students join with your link, using their school email, and confirm, we move your next charge back a month.",
    "Your invite link: " + inviteLink(code, src), "See who's joined: " + progressLink(code), ""],
} : { html: "", text: [] };

/** Monthly subscribers: alerts on now, renews monthly, cancel anytime through the Stripe portal. */
export function monthlyEmail(code?: string) {
  const inv = invite(code, "email-monthly");
  const heading = "Your instant alerts are on.";
  const inner = `<p style="margin:0 0 16px">Thanks for subscribing. When a new engineering internship or co-op opens at a company we track, we'll email this address within minutes. No confirmation step needed.</p>
<div style="margin:0 0 16px;padding:16px;border-left:3px solid #1F6FEB;background:#eef4ff;border-radius:6px">
<p style="margin:0 0 6px;font-weight:600">$9.99 a month, cancel anytime</p>
<p style="margin:0">Your plan renews each month until you cancel. To cancel or update your card, go to <a href="${PORTAL}" style="color:#1F6FEB">your billing page</a> and sign in with this email. Alerts keep coming until the end of the month you've paid for.</p>
<p style="margin:10px 0 0"><b>Unsubscribing from our emails doesn't cancel your plan.</b> It stops the alerts, but you'd still be charged until you cancel on the billing page.</p></div>
${inv.html}<p style="margin:0 0 16px;color:#5b6475;font-size:14px">Add the sender to your contacts so alerts don't land in spam.</p>`;
  const text = [heading, "",
    "Thanks for subscribing. When a new engineering internship or co-op opens at a company we track, we'll email this address within minutes.", "",
    "$9.99 a month, renews monthly until you cancel. Cancel or update your card anytime: " + PORTAL + " (sign in with this email).", "",
    "Unsubscribing from our emails doesn't cancel your plan. It stops the alerts, but you'd still be charged until you cancel on the billing page.", "", ...inv.text,
    "Questions? Reply to this email.", "", "InternSignal by Calstead Studios · internsignal.com"].join("\n");
  return { subject: "Your InternSignal instant alerts are on", html: shell(heading, inner, NAMES.monthly), text };
}

/** Free week started with a card on file: what happens next, when the first charge is, and how to stop it. */
const ACCOUNT = "https://internsignal.com/account/";
export function trialEmail(endsAt: string, subId?: string, code?: string) {
  const inv = invite(code, "email-trial");
  const day = fmtDate(endsAt), heading = "Your free week is on.";
  const fields = subId ? `https://internsignal.com/fields.html?s=${subId}` : null;
  const inner = `<p style="margin:0 0 16px">When a new engineering internship or co-op opens at a company we track, we'll email this address, usually within minutes. There's nothing to confirm.</p>
<p style="margin:0 0 16px"><b>See your matches:</b> <a href="${ACCOUNT}" style="color:#1F6FEB">log in to your account</a> with this email. There's no password: we email you a link when you log in.</p>
<div style="margin:0 0 16px;padding:16px;border-left:3px solid #1F6FEB;background:#eef4ff;border-radius:6px">
<p style="margin:0 0 6px;font-weight:600">Free until ${day}, then $9.99 a month</p>
<p style="margin:0">You haven't been charged. On ${day} your card will be charged $9.99 plus any sales tax, and again each month until you cancel. We'll email you 3 days before the first charge.</p>
<p style="margin:10px 0 0"><b>Don't want to keep it?</b> Cancel online before ${day} and you won't pay anything. You keep the alerts for the rest of the week.</p>
<p style="margin:14px 0 0"><a href="${PORTAL}" style="color:#1F6FEB;font-weight:600">Cancel or manage your plan</a> (sign in with this email)</p>
<p style="margin:10px 0 0"><b>Unsubscribing from our emails doesn't cancel your plan.</b></p></div>
` + (fields ? `<p style="margin:0 0 16px">Too many, or the wrong kind? <a href="${esc(fields)}" style="color:#1F6FEB">Change your fields</a> anytime.</p>
` : "")
    + inv.html + `<p style="margin:0 0 16px;color:#5b6475;font-size:14px">Add the sender to your contacts so alerts don't land in spam.</p>`;
  const text = [heading, "", "When a new engineering internship or co-op opens at a company we track, we'll email this address, usually within minutes.", "",
    `See your matches: ${ACCOUNT} (log in with this email; there's no password, we email you a link).`, "",
    `Free until ${day}, then $9.99 a month. You haven't been charged. On ${day} your card will be charged $9.99 plus any sales tax, and again each month until you cancel. We'll email you 3 days before the first charge.`, "",
    `Don't want to keep it? Cancel online before ${day} and you won't pay anything: ${PORTAL} (sign in with this email).`, "",
    "Unsubscribing from our emails doesn't cancel your plan.", "", ...(fields ? ["Change your fields: " + fields, ""] : []), ...inv.text, "Questions? Reply to this email.", "", FOOT].join("\n");
  return { subject: `Your free week is on. First charge ${day} unless you cancel`, html: shell(heading, inner, null), text };
}

/** Sent 3 days before the free week (or a free month earned by inviting friends) turns into a paid month. */
export function trialEndingEmail(endsAt: string, free: "week" | "month" = "week") {
  const day = fmtDate(endsAt), heading = `Your free ${free} ends ${day}.`;
  const inner = `<p style="margin:0 0 16px">On <b>${day}</b> your card will be charged <b>$9.99</b> plus any sales tax for a month of instant alerts, and again each month until you cancel.</p>
<p style="margin:0 0 16px"><b>Want to keep them?</b> You don't need to do anything.</p>
<p style="margin:0 0 16px"><b>Don't want to?</b> Cancel before ${day} and you won't be charged. You'll still get the free roundup every Monday.</p>
<p style="margin:24px 0"><a href="${PORTAL}" style="background:#1F6FEB;color:#fff;text-decoration:none;padding:14px 22px;border-radius:8px;font-weight:600;display:inline-block">Cancel or manage my plan</a></p>
<p style="margin:0 0 16px;color:#5b6475;font-size:14px">Sign in with this email address. You'll get a sign-in link from Calstead Studios, our parent company. Unsubscribing from our emails doesn't cancel your plan.</p>`;
  const text = [heading, "", `On ${day} your card will be charged $9.99 plus any sales tax for a month of instant alerts, and again each month until you cancel.`, "",
    "Want to keep them? You don't need to do anything.", "", `Don't want to? Cancel before ${day} and you won't be charged: ${PORTAL} (sign in with this email).`, "",
    "Unsubscribing from our emails doesn't cancel your plan.", "", "Questions? Reply to this email.", "", FOOT].join("\n");
  return { subject: `Reminder: your free ${free} ends ${day}, then $9.99 a month`, html: shell(heading, inner, null), text };
}

/** Sent when a monthly plan ends (cancelled, or payment failed for good). */
export function endedEmail() {
  const heading = "Your InternSignal plan has ended.";
  const inner = `<p style="margin:0 0 16px">Your matches and instant alerts are off, and you won't be charged again. Your profile is still saved.</p>
<p style="margin:0 0 16px">Want them back? <a href="https://buy.stripe.com/aFadRac6a7cy5fg0xl1ck03" style="color:#1F6FEB">Restart your plan</a> anytime, with this email address.</p>`;
  const text = [heading, "", "Your matches and instant alerts are off, and you won't be charged again. Your profile is still saved.", "",
    "Restart anytime, with this email address: https://buy.stripe.com/aFadRac6a7cy5fg0xl1ck03", "", "InternSignal by Calstead Studios · internsignal.com"].join("\n");
  return { subject: "Your InternSignal plan has ended", html: shell(heading, inner, NAMES.monthly), text };
}
