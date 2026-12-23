// Emails for accounts: the sign-in link and the high alert. withFooter() adds the mailing address and opt-out line.
import { esc } from "./util.ts";
import { GOOD, STRONG } from "./match-rules.ts";

const BRAND = "InternSignal by Calstead Studios";
export const ACCOUNT = "https://internsignal.com/account/";
const page = (inner: string) => `<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:Inter,Arial,sans-serif;color:#0b1220;font-size:16px;line-height:1.55">
<div style="max-width:560px;margin:0 auto;padding:32px 24px">
<p style="font-weight:700;font-size:18px;margin:0 0 24px"><span style="color:#1F6FEB">&#9679;</span> InternSignal</p>
${inner}
<p style="margin:28px 0 0;color:#5f6f86;font-size:12px">${BRAND}</p>
</div></body></html>`;
const button = (href: string, label: string) => `<a href="${esc(href)}" style="background:#1b66dc;color:#fff;text-decoration:none;padding:13px 20px;border-radius:8px;font-weight:600;display:inline-block">${label}</a>`;

export function signInEmail(token: string, code: string) {
  const link = `${ACCOUNT}#t=${token}`;
  return {
    subject: `${code} is your InternSignal login code`,
    text: `Your InternSignal login code is ${code}\n\nType it on the page where you asked to log in, or open this link on the device you want to use:\n${link}\n\nBoth work once, for 1 hour. We'll never ask you for this code.\n\nDidn't ask for it? Ignore this email and nothing happens.\n\n${BRAND}`,
    html: page(`<h1 style="font-size:24px;margin:0 0 12px">Log in to InternSignal</h1>
<p style="margin:0 0 8px">Type this code on the page where you asked to log in:</p><p style="font-size:34px;font-weight:700;letter-spacing:6px;margin:0 0 20px">${code}</p>
<p style="margin:0 0 12px">Or log in on this device:</p><p style="margin:0 0 20px">${button(link, "Log in")}</p>
<p style="margin:0 0 8px;color:#5b6475;font-size:14px">Both work once, for 1 hour. We'll never ask you for this code.</p>
<p style="margin:0;color:#5b6475;font-size:14px">Didn't ask for it? Ignore this email and nothing happens.</p>`),
  };
}

export function planCancelledEmail(until: string) {
  const day = new Date(until).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
  return {
    subject: "Your InternSignal plan is cancelled",
    text: `Your plan is cancelled, and you won't be charged again.\n\nYou keep your matches and alerts until ${day}.\n\nChanged your mind? Turn it back on before then: ${ACCOUNT}#billing\n\n${BRAND}`,
    html: page(`<h1 style="font-size:24px;margin:0 0 12px">Your plan is cancelled</h1>
<p style="margin:0 0 12px">You won't be charged again. You keep your matches and alerts until <b>${day}</b>.</p><p style="margin:0">Changed your mind? <a href="${ACCOUNT}#billing" style="color:#1b66dc">Turn it back on</a> before then.</p>`),
  };
}

export type Hit = { company: string; title: string; location: string; url: string; score: number; why: string[]; watch: string[]; fix: string };
export function highAlertEmail(hits: Hit[]) {
  const [first] = hits, strong = first.score >= STRONG, more = hits.length - 1;
  const label = (h: Hit) => `${h.score >= STRONG ? "Strong match" : h.score >= GOOD ? "Good match" : "Possible match"} · ${h.score}`;
  return {
    subject: `${strong ? "High alert" : first.score >= GOOD ? "Good match" : "Possible match"}: ${first.company}, ${first.title}`.slice(0, 120) + (more ? ` (+${more} more)` : ""),
    text: `${strong ? "This one looks like you." : "This one could fit."}\n\n` + hits.map((h) =>
      `${label(h)}\n${h.title}\n${h.company}, ${h.location || "location not listed"}\n${h.why.map((w) => `+ ${w}`).join("\n")}${h.watch.length ? "\n" + h.watch.map((w) => `! ${w}`).join("\n") : ""}${h.fix ? `\nFix this first: ${h.fix}` : ""}\nApply: ${h.url}`).join("\n\n")
      + `\n\nScores come from AI comparing your profile with the posting. It can miss things, so read the posting before you apply.\nGet a message to send someone there, written from your résumé: ${ACCOUNT}\nSee all your matches or change what you get: ${ACCOUNT}`,
    html: page(`<h1 style="font-size:26px;letter-spacing:-.02em;margin:0 0 18px">${strong ? "This one looks like you." : "This one could fit."}</h1>
` + hits.map((h) => `<div style="margin:0 0 16px;padding:20px;background:#fff;border:1px solid #dbe3ef;border-radius:12px">
<p style="margin:0 0 8px;font-size:13px;font-weight:700;color:${h.score >= STRONG ? "#0a7a3e" : "#1b66dc"}">${label(h)}</p>
<p style="margin:0;font-size:19px;font-weight:700;line-height:1.3">${esc(h.title)}</p>
<p style="margin:2px 0 12px;color:#475569">${esc(h.company)} · ${esc(h.location || "location not listed")}</p>
${h.why.map((w) => `<p style="margin:0 0 6px"><span style="color:#0a7a3e;font-weight:700">&#10003;</span> ${esc(w)}</p>`).join("")}
${h.watch.map((w) => `<p style="margin:0 0 6px;color:#7a4b00"><b>Check:</b> ${esc(w)}</p>`).join("")}
${h.fix ? `<p style="margin:12px 0 0;padding:12px 14px;background:#eef4ff;border-radius:8px"><b>Fix this before you apply:</b> ${esc(h.fix)}</p>` : ""}
<p style="margin:16px 0 0">${button(h.url, "See the posting")}</p></div>`).join("\n")
      + `<p style="margin:0 0 10px;color:#5b6475;font-size:14px">Scores come from AI comparing your profile with the posting. It can miss things, so read the posting before you apply.</p>
<p style="margin:0 0 10px;font-size:14px"><a href="${ACCOUNT}" style="color:#1b66dc">Get a message to send someone there</a>, written from your résumé.</p>
<p style="margin:0;font-size:14px"><a href="${ACCOUNT}" style="color:#1b66dc">See all your matches, or change what you get</a></p>`),
  };
}
