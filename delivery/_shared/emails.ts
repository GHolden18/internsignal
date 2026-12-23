// The one email a buyer gets, by product. Shared by the webhook and the preview script.
import { esc } from "./util.ts";

const NAMES: Record<string, string> = { playbook: "The Internship Playbook", bundle: "Playbook + season of alerts", season: "Season of instant alerts", monthly: "Instant alerts, $9.99 a month" };
/** Forwards to the Stripe customer portal (docs/billing). Emails link to our own domain because
 *  links to a different domain than the sender's look like phishing to school mail filters. */
export const PORTAL = "https://internsignal.com/billing/";

export function buyerEmail(product: string, link: string | null, linkDays = 7) {
  if (product === "monthly") return monthlyEmail();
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

function shell(heading: string, inner: string, bought: string) {
  return `<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:Inter,Arial,sans-serif;color:#0b1220">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-weight:700;font-size:18px;margin:0 0 24px"><span style="color:#1F6FEB">&#9679;</span> InternSignal</p>
<h1 style="font-size:24px;margin:0 0 12px">${heading}</h1>
${inner}
<p style="margin:0;color:#5b6475;font-size:14px">Questions? Just reply to this email.</p>
<p style="margin:24px 0 0;color:#8a93a3;font-size:12px">You bought: ${bought}. All sales final.<br>InternSignal by Calstead Studios · internsignal.com</p>
</div></body></html>`;
}

/** Monthly subscribers: alerts on now, renews monthly, cancel anytime through the Stripe portal. */
export function monthlyEmail() {
  const heading = "Your instant alerts are on.";
  const inner = `<p style="margin:0 0 16px">Thanks for subscribing. When a new engineering internship or co-op opens at a company we track, we'll email this address within minutes. No confirmation step needed.</p>
<div style="margin:0 0 16px;padding:16px;border-left:3px solid #1F6FEB;background:#eef4ff;border-radius:6px">
<p style="margin:0 0 6px;font-weight:600">$9.99 a month, cancel anytime</p>
<p style="margin:0">Your plan renews each month until you cancel. To cancel or update your card, go to <a href="${PORTAL}" style="color:#1F6FEB">your billing page</a> and sign in with this email. Alerts keep coming until the end of the month you've paid for.</p>
<p style="margin:10px 0 0"><b>Unsubscribing from our emails doesn't cancel your plan.</b> It stops the alerts, but you'd still be charged until you cancel on the billing page.</p></div>
<p style="margin:0 0 16px;color:#5b6475;font-size:14px">Add the sender to your contacts so alerts don't land in spam.</p>`;
  const text = [heading, "",
    "Thanks for subscribing. When a new engineering internship or co-op opens at a company we track, we'll email this address within minutes.", "",
    "$9.99 a month, renews monthly until you cancel. Cancel or update your card anytime: " + PORTAL + " (sign in with this email).", "",
    "Unsubscribing from our emails doesn't cancel your plan. It stops the alerts, but you'd still be charged until you cancel on the billing page.", "",
    "Questions? Reply to this email.", "", "InternSignal by Calstead Studios · internsignal.com"].join("\n");
  return { subject: "Your InternSignal instant alerts are on", html: shell(heading, inner, NAMES.monthly), text };
}

/** Sent when a monthly plan ends (cancelled, or payment failed for good). */
export function endedEmail() {
  const heading = "Your instant alerts have ended.";
  const inner = `<p style="margin:0 0 16px">Your InternSignal monthly plan has ended, so instant alerts are off and you won't be charged again.</p>
<p style="margin:0 0 16px">Want them back? <a href="https://buy.stripe.com/aFadRac6a7cy5fg0xl1ck03" style="color:#1F6FEB">Restart instant alerts</a> anytime.</p>`;
  const text = [heading, "", "Your InternSignal monthly plan has ended, so instant alerts are off and you won't be charged again.", "",
    "Restart anytime: https://buy.stripe.com/aFadRac6a7cy5fg0xl1ck03", "", "InternSignal by Calstead Studios · internsignal.com"].join("\n");
  return { subject: "Your InternSignal instant alerts have ended", html: shell(heading, inner, NAMES.monthly), text };
}
