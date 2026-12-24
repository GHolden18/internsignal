// The email a student gets the moment their plan starts: a receipt first, then how to get something out of it.
// Order on purpose: what they got, what it costs and when, what to do next, and managing the plan last.
// The price, first charge date and how to cancel must stay in this email (automatic-renewal laws).
import { FIELDS } from "./alert-rules.ts";
import { esc } from "./util.ts";

const SITE = "https://internsignal.com";
const ACCOUNT = `${SITE}/account/`, PORTAL = `${SITE}/billing/`, BOOK = `${SITE}/account/`; // the full playbook, in the account
const HERO = `${SITE}/email/receipt-hero-v2.png`, LOGO = `${SITE}/email/logo.png`;
const NIGHT = "#1c4b96", INK = "#0f172a", BODY = "#334155", MUTED = "#5f6f86", BLUE = "#1b66dc", LINE = "#e2e8f0", GREEN = "#0a7a3e";
const FONT = "Inter,'Helvetica Neue',Arial,sans-serif";

export type Receipt = {
  /** Set for a free week: when the first charge happens. */
  trialEnds?: string;
  /** Set for a paid month, in cents, from Stripe. */
  paid?: { subtotal: number; total: number };
  picks?: string[] | null;
  fieldsUrl?: string | null;
  invite: { html: string; text: string[] };
};

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/Chicago" });
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const link = (href: string, label: string) => `<a href="${esc(href)}" style="color:${BLUE};font-weight:600">${label}</a>`;
const button = (href: string, label: string, bg = BLUE, ink = "#ffffff") => `<a href="${esc(href)}" style="background:${bg};color:${ink};text-decoration:none;padding:15px 26px;border-radius:8px;font-weight:700;font-size:16px;line-height:1.2;display:inline-block">${label}</a>`;
const h2 = (s: string) => `<h2 style="margin:0 0 16px;font-size:26px;line-height:1.15;letter-spacing:-.02em;color:${INK}">${s}</h2>`;
const section = (inner: string, bg = "#ffffff") => `<tr><td class="pad" bgcolor="${bg}" style="background:${bg};padding:36px 40px">${inner}</td></tr>`;

/** "Marketing & communications, Design & creative and 2 more" */
function watching(picks?: string[] | null): string {
  if (!picks?.length) return "";
  const names = picks.map((p) => FIELDS[p]).filter(Boolean), more = names.length - 3;
  return more > 0 ? `${names.slice(0, 3).join(", ")} and ${more} more` : names.join(", ");
}

const GOT: [string, string][] = [
  ["Your matches", "Open roles scored against your profile, with the reasons why"],
  ["High alerts and instant alerts", "An email when a strong match or a new role in your fields opens"],
  ["Résumé fixes", "One thing to fix before you apply, on each good match"],
  ["Messages to send", "A note to someone at the company, written from your résumé"],
  ["The Internship Playbook", "Every chapter, with your details filled in on the message templates"],
];

const STEPS: { when: string; what: string; how: string; url?: string; label?: string }[] = [
  { when: "Today", what: "Look through your matches", how: "Tap Save, I applied or Not for me on at least three. Your scores start learning from what you pick." },
  { when: "When an alert lands", what: "Apply within the first hour", how: "Make the résumé fix we suggest, apply, then message someone who works there.", url: `${BOOK}#chapter-5`, label: "See the first-hour checklist" },
  { when: "This week", what: "Find 10 people from your school", how: "Look up alumni at the companies you want most and send your first messages.", url: `${BOOK}#chapter-2`, label: "How to find them" },
  { when: "Weeks 2 to 4", what: "Keep going", how: "About five new messages and one call a week. New roles open all year, so a quiet week doesn't mean you're doing it wrong.", url: `${BOOK}#first-30-days`, label: "Follow the 30-day plan" },
];

const NOTE = [
  "I built InternSignal because I was the student without connections. I've landed three internships, and none of them came from applying and waiting.",
  "For one of them, I applied about 30 minutes after the posting went up. The other two came from people: alumni I messaged, and then the team I met on the first internship.",
  "That's what this is for. We watch for the openings so you can spend your time on the part that takes a person. It can take a while, so give it more than one week of effort.",
  "Stuck on something? Reply to this email. It comes to me.",
];

export function receiptEmail(r: Receipt) {
  const trial = !!r.trialEnds, ends = trial ? day(r.trialEnds!) : "", fields = watching(r.picks);
  const heading = trial ? "You're in. Your free week is on." : "You're in. Your plan is on.";
  const intro = `We're watching 2,000+ company job boards for you.${fields ? ` Your fields: ${fields}.` : ""}`;
  const total = trial ? "$0.00" : money(r.paid?.total ?? 999);
  const tax = r.paid ? r.paid.total - r.paid.subtotal : 0;
  const terms = trial
    ? `On ${ends} your card will be charged $9.99 plus any sales tax, and again each month until you cancel. We'll email you 3 days before the first charge. Cancel online before ${ends} and you won't pay anything. The link is at the bottom of this email.`
    : "Your card is charged $9.99 plus any sales tax each month until you cancel. Cancel online anytime and you keep everything until the end of the month you've paid for. The link is at the bottom of this email.";
  const termsHead = trial ? `Free until ${ends}, then $9.99 a month` : "$9.99 a month, cancel anytime";
  const unsub = "Unsubscribing from our emails doesn't cancel your plan.";
  const subject = trial ? "You're in. Here's how to use your free week" : "You're in. Your InternSignal receipt";
  const tip = "No high alerts after a few days? Lower the alert score on your matches page and more roles will clear it.";

  const row = (a: string, b: string, last = false) => `<tr><td style="padding:14px 12px 14px 0;border-bottom:${last ? "0" : `1px solid ${LINE}`};color:${BODY};font-size:15px;line-height:1.45">${a}</td><td align="right" valign="top" style="padding:14px 0;border-bottom:${last ? "0" : `1px solid ${LINE}`};font-size:15px;line-height:1.45;font-weight:700;white-space:nowrap;color:${trial ? GREEN : INK}">${b}</td></tr>`;
  const sum = (a: string, b: string, big = false) => `<tr><td style="padding:${big ? "14px 0 0" : "8px 0 0"};color:${big ? INK : BODY};font-size:${big ? 20 : 15}px;font-weight:${big ? 700 : 400}">${a}</td><td align="right" style="padding:${big ? "14px 0 0" : "8px 0 0"};color:${INK};font-size:${big ? 20 : 15}px;font-weight:${big ? 700 : 400}">${b}</td></tr>`;

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${subject}</title>
<style>@media (max-width:480px){.pad{padding:30px 22px !important}.top{padding:26px 22px 0 !important}.h1{font-size:36px !important}.out{padding:0 !important}}</style></head>
<body style="margin:0;padding:0;background:#eef1f6;font-family:${FONT};color:${INK};font-size:16px;line-height:1.55">
<div style="display:none;max-height:0;overflow:hidden">${trial ? `Free until ${ends}, then $9.99 a month.` : `Receipt: ${total} paid.`} Start with your matches.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eef1f6"><tr><td class="out" align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;text-align:left">
<tr><td class="top" bgcolor="${NIGHT}" style="background:${NIGHT};padding:32px 40px 0">
<p style="margin:0 0 34px;font-size:18px;font-weight:700;color:#eef2f8"><img src="${LOGO}" width="28" height="28" alt="" style="vertical-align:middle;border:0;border-radius:6px;margin-right:9px">InternSignal</p>
<h1 class="h1" style="margin:0 0 16px;font-size:46px;line-height:1;letter-spacing:-.04em;color:#ffffff">${heading.replace(". ", ".<br>")}</h1>
<p style="margin:0 0 26px;font-size:17px;line-height:1.5;color:#dbe4f1">${esc(intro)}</p>
<p style="margin:0 0 30px">${button(ACCOUNT, "See my matches", "#ffd15c", "#07132b")}</p></td></tr>
<tr><td bgcolor="${NIGHT}" style="background:${NIGHT};font-size:0;line-height:0"><img src="${HERO}" width="600" alt="A drawing of a student at an open door, with someone inside waving them in." style="display:block;width:100%;height:auto;border:0;color:#dbe4f1;font-size:14px;line-height:1.5"></td></tr>
${section(`${h2("Your receipt")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${GOT.map(([a, b]) => row(`<b style="color:${INK}">${a}</b><br>${b}`, trial ? "FREE" : "Included")).join("\n")}
${trial ? "" : sum("InternSignal, 1 month", money(r.paid?.subtotal ?? 999)) + (tax > 0 ? sum("Sales tax", money(tax)) : "")}
${sum(trial ? "Total today" : "Total paid", total, true)}
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px"><tr><td bgcolor="#eef4ff" style="background:#eef4ff;border-radius:10px;padding:18px 20px;font-size:15px;line-height:1.5;color:${BODY}"><b style="color:${INK};font-size:16px">${termsHead}</b><br>${terms}</td></tr></table>`)}
${section(`${h2("What to expect")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${STEPS.map((s, i) => `<tr><td width="44" valign="top" style="padding:0 0 ${i < 3 ? 24 : 0}px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="30" height="30" align="center" bgcolor="${BLUE}" style="background:${BLUE};border-radius:15px;color:#ffffff;font-size:14px;font-weight:700;line-height:30px">${i + 1}</td></tr></table></td>
<td valign="top" style="padding:0 0 ${i < 3 ? 24 : 0}px;font-size:15px;line-height:1.5;color:${BODY}"><span style="color:${BLUE};font-size:14px;font-weight:700">${s.when}</span><br><b style="color:${INK};font-size:18px;line-height:1.35">${s.what}</b><br>${s.how}${s.url ? `<br>${link(s.url, s.label!)}` : ""}</td></tr>`).join("\n")}
</table>`, "#f7f8fa")}
${section(`${h2("Make your matches better")}
<p style="margin:0 0 14px;color:${BODY}">The more we know, the better the scores. Add your résumé and say what you'd love to do, in your own words.</p>
<p style="margin:0 0 22px;color:${BODY}">${tip}</p>
<p style="margin:0">${button(ACCOUNT, "Update my profile")}${r.fieldsUrl ? `<span style="display:inline-block;padding:14px 0 0 0">&nbsp;&nbsp;&nbsp;${link(r.fieldsUrl, "Change my fields")}</span>` : ""}</p>`)}
${section(`<h2 style="margin:0 0 16px;font-size:26px;line-height:1.15;letter-spacing:-.02em;color:#ffffff">A note from the founder</h2>
${NOTE.map((p) => `<p style="margin:0 0 14px;color:#dbe4f1">${p}</p>`).join("\n")}
<p style="margin:20px 0 0;color:#ffffff;font-weight:700">Gabe<br><span style="font-weight:400;color:#b6c4d9;font-size:14px">Founder, InternSignal</span></p>`, NIGHT)}
${r.invite.html ? section(r.invite.html) : ""}
${section(`<p style="margin:0 0 8px;font-size:14px;color:${MUTED}"><b>Your plan.</b> ${link(PORTAL, "Cancel or manage your plan")} on your account page. Log in with this email. There's no password: we email you a code.</p>
<p style="margin:0 0 8px;font-size:14px;color:${MUTED}"><b>${unsub}</b> It stops the alerts, but you'd still be charged until you cancel.</p>
<p style="margin:0 0 8px;font-size:14px;color:${MUTED}">Matches are scored by AI, which can miss things, so read each posting before you apply. Add this sender to your contacts so alerts don't land in spam.</p>
<p style="margin:16px 0 0;font-size:12px;color:${MUTED}">InternSignal by Calstead Studios · <a href="${SITE}/terms.html" style="color:${MUTED}">Terms</a> · <a href="${SITE}/privacy.html" style="color:${MUTED}">Privacy</a></p>`, "#f7f8fa")}
</table></td></tr></table></body></html>`;

  const text = [heading, "", intro, "", `See your matches: ${ACCOUNT}`, "",
    "YOUR RECEIPT", ...GOT.map(([a]) => `${a}: ${trial ? "free" : "included"}`), ...(tax > 0 ? [`InternSignal, 1 month: ${money(r.paid!.subtotal)}`, `Sales tax: ${money(tax)}`] : []),
    `${trial ? "Total today" : "Total paid"}: ${total}`, "", `${termsHead}. ${terms}`, "",
    "WHAT TO EXPECT", ...STEPS.map((s, i) => `${i + 1}. ${s.when}: ${s.what}. ${s.how}${s.url ? ` ${s.url}` : ""}`), "",
    "MAKE YOUR MATCHES BETTER", `Add your résumé and say what you'd love to do: ${ACCOUNT}`, tip, ...(r.fieldsUrl ? [`Change your fields: ${r.fieldsUrl}`] : []), "",
    "A NOTE FROM THE FOUNDER", ...NOTE, "Gabe, founder of InternSignal", "", ...r.invite.text,
    `Cancel or manage your plan: ${PORTAL} (log in with this email).`, `${unsub} It stops the alerts, but you'd still be charged until you cancel.`, "",
    "InternSignal by Calstead Studios · internsignal.com"].join("\n");
  return { subject, html, text };
}
