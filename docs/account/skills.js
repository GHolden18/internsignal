// The Skills tab of the account page: pick a conversation, have it (typed or out loud), read the report.
// The page loads this only for students who have the tab, and shares its helpers ($, esc, api, tab, me, blocks). Server: delivery/practice/.
skills = (() => {
  const TALKS = [ // key, name, what it is, spoken minutes, button when typed
    ["behavioral", "Interview", "“Tell me about a time…” with follow-ups when your answer is missing something.", 10],
    ["call", "Career call", "They have the kind of job you want. Learn what makes a candidate competitive, without asking for a job.", 10],
    ["screen", "Phone screen", "The quick first call: who you are, why this role, when you can start.", 5],
    ["project", "Project talk", "Someone in your field picks one thing on your résumé and keeps asking why.", 15],
    ["message", "LinkedIn note", "Write to a person who gets forty of these. See if they would answer, and why.", 0]];
  const STYLES = [["friendly", "Friendly", "Warm and patient. Good for a first try."], ["neutral", "Neutral", "Polite and hard to read, like most first interviews."], ["rushed", "In a rush", "Has another meeting in ten minutes. Get to the point."], ["skeptical", "Skeptical", "Asks for proof of what you say you did."]];
  const nameOf = k => TALKS.find(t => t[0] === k)[1], box = $("p-s"), post = b => api(b, PRACTICE);
  let S = window.SKILLS, style = "neutral", out = S.voice, job = null, view = "home", pick = "behavioral", now = null, report = null, call = null, busy = false, note = "";
  $("stats").insertAdjacentHTML("afterend", '<div class="stats" id="s-stats" hidden></div>');

  // ---- the drawings: flat shapes, no image files. Faces come from the partner's name, so Dana always looks like Dana. ----
  const LOOKS = [["#c98a5e", "#1d1512", 1], ["#8d5a3b", "#140d0a", 0], ["#b97a4d", "#1d1512", 1], ["#f0c19c", "#6b3a1e", 1], ["#f0c19c", "#6b3a1e", 0], ["#e6b088", "#3a2114", 0], ["#8d5a3b", "#140d0a", 1], ["#c98a5e", "#1d1512", 0]];
  const PEOPLE = ["Dana", "Marcus", "Priya", "Elena", "Sam", "Theo", "Grace", "Omar"], look = name => LOOKS[Math.max(0, PEOPLE.indexOf(name))]; // same names as practice-rules.ts
  const person = (x, y, s, [skin, hair, long], top) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-112 190C-112 104-72 78-26 70H26C72 78 112 104 112 190z" fill="${top}"/><path d="M-20 36V74C-14 92 14 92 20 74V36z" fill="${skin}"/><path d="M-20 48C-10 60 10 60 20 48V58C8 70-8 70-20 58z" opacity=".14"/><ellipse cy="4" rx="39" ry="46" fill="${skin}"/><path d="${long ? "M-46 34C-62-66 62-66 46 34C44 40 34 40 34 30C38-6 24-24 0-26C-24-24-38-6-34 30C-34 40-44 40-46 34z" : "M-43-8C-48-60 48-62 43-8C36-26 18-34-8-32C-26-30-38-22-43-8z"}" fill="${hair}"/><circle cx="-14" cy="4" r="3.6" fill="#10203c"/><circle cx="14" cy="4" r="3.6" fill="#10203c"/><path d="M-11 24Q0 33 11 24" fill="none" stroke="#10203c" stroke-width="3.4" stroke-linecap="round"/></g>`;
  const svg = (view, inner, more = "") => `<svg viewBox="${view}" aria-hidden="true" focusable="false" ${more}>${inner}</svg>`;
  /** The interview room. `you` adds the student's back and the lamp, for the wide picture. `view` is the part that shows. */
  const room = (who, you, view = "162 20 580 430") => svg(you ? "-520 0 1280 520" : view, `<rect x="-520" width="1700" height="520" fill="#1c4b96"/><path d="M300 50h410v220H300z" fill="#ffd98a"/><circle cx="595" cy="142" r="37" fill="#fff3d0"/>${CITY.map(([x, w, h, c]) => `<rect x="${x}" y="${270 - h}" width="${w}" height="${h}" fill="${["#e9a94e", "#dd9440", "#f0b860"][c]}"/>`).join("")}<path d="M437 50v220M573 50v220" stroke="#0e2a57" stroke-width="8"/><path d="M300 50h410v220H300z" fill="none" stroke="#0e2a57" stroke-width="10"/>
    ${you ? '<path d="M70 0h5v96h-5z" fill="#0e2a57"/><path d="M22 140C22 78 124 78 124 140z" fill="#ffd15c"/><path d="M22 140L-110 520H256L124 140z" fill="#ffd15c" opacity=".14"/>' : ""}${person(452, 206, 1.28, who, "#f4f7fc")}<path d="M428 300L452 336L476 300" fill="none" stroke="#c4d2e6" stroke-width="7"/><path d="M${you ? 200 : -520} 404H1180v116H${you ? 200 : -520}z" fill="#8a4f2a"/><path d="M${you ? 200 : -520} 404H1180v13H${you ? 200 : -520}z" fill="#a8653a"/>
    <rect x="526" y="370" width="112" height="9" rx="4" fill="#dbe4f1" transform="rotate(-3 580 374)"/><rect x="534" y="384" width="112" height="20" rx="4" fill="#fff"/><path d="M664 360h48v44h-48z" fill="#ffd15c"/><path d="M712 370h11a11 11 0 0 1 0 23h-11" fill="none" stroke="#ffd15c" stroke-width="7"/><path d="M679 348q-8-12 0-22M697 348q-8-12 0-22" fill="none" stroke="#dbe4f1" stroke-width="5" stroke-linecap="round"/>
    ${you ? '<path d="M-30 520C-30 396 30 366 92 354H176C238 366 296 400 296 520z" fill="#07132b"/><path d="M112 300h44v66c-10 14-34 14-44 0z" fill="#e6b088"/><path d="M82 262C78 180 190 180 186 262C186 304 170 334 134 334C98 334 82 304 82 262z" fill="#3a2114"/>' : ""}`, `preserveAspectRatio="${you ? "xMax" : "xMid"}YMax slice"`);
  const CITY = [[300,33,82,0],[333,49,94,1],[382,30,55,0],[412,26,95,2],[438,35,51,0],[473,42,112,1],[515,34,66,0],[549,34,71,0],[583,52,77,1],[635,32,65,1],[667,35,91,0],[702,8,121,1]];
  const face = name => svg("-60 -62 120 120", `<circle r="60" cy="-2" fill="#bcd6ff"/>${person(0, 0, .8, look(name), "#1b66dc")}`, 'class="face"');
  const small = inner => svg("0 0 220 170", inner);
  const ART = {
    behavioral: small(`<path d="M0 0h220v170H0z" fill="#bcd6ff"/>${person(110, 64, .54, LOOKS[4], "#1b66dc")}<path d="M0 134h220v36H0z" fill="#8a4f2a"/><rect x="140" y="124" width="46" height="10" rx="2" fill="#fff"/>`),
    call: small('<path d="M0 0h220v170H0z" fill="#ffd98a"/><path d="M0 128h220v42H0z" fill="#8a4f2a"/><path d="M34 76h64v36a20 20 0 0 1-20 20H54a20 20 0 0 1-20-20z" fill="#fff"/><path d="M98 86h8a13 13 0 0 1 0 27h-8" fill="none" stroke="#fff" stroke-width="8"/><path d="M126 76h64v36a20 20 0 0 1-20 20h-24a20 20 0 0 1-20-20z" fill="#1b66dc"/><path d="M190 86h4a13 13 0 0 1 0 27h-4" fill="none" stroke="#1b66dc" stroke-width="8"/><path d="M54 62q-9-12 0-24M76 62q-9-12 0-24M146 62q-9-12 0-24M168 62q-9-12 0-24" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>'),
    screen: small(`<path d="M0 0h220v170H0z" fill="#1b66dc"/><g transform="rotate(8 110 90)"><rect x="66" y="16" width="88" height="176" rx="16" fill="#07132b"/><rect x="73" y="24" width="74" height="160" rx="10" fill="#dbe7fd"/>${person(110, 72, .33, LOOKS[1], "#07132b")}<path d="M73 118h74v66H73z" fill="#dbe7fd"/><circle cx="93" cy="138" r="11" fill="#d63b30"/><circle cx="127" cy="138" r="11" fill="#1f9d55"/></g><path d="M44 58q-14 28 0 58M26 46q-20 40 0 82M178 58q14 28 0 58M196 46q20 40 0 82" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`),
    project: small('<path d="M0 0h220v170H0z" fill="#0e2a57"/><path d="M50 132L38 170M170 132l12 38" stroke="#8fb4ee" stroke-width="7"/><rect x="22" y="20" width="176" height="112" rx="6" fill="#fff"/><path d="M44 106L76 52H144L176 106zM76 52L98 106L110 52L132 106L144 52" fill="none" stroke="#1b66dc" stroke-width="6" stroke-linejoin="round"/><path d="M150 84a18 18 0 1 0 20 12" fill="none" stroke="#e0662a" stroke-width="5" stroke-linecap="round"/><rect x="60" y="134" width="46" height="8" rx="4" fill="#ffd15c"/>'),
    message: small('<path d="M0 0h220v170H0z" fill="#dbe7fd"/><rect x="40" y="26" width="140" height="98" rx="8" fill="#07132b"/><rect x="48" y="34" width="124" height="82" rx="3" fill="#fff"/><circle cx="68" cy="56" r="11" fill="#ffd15c"/><rect x="86" y="48" width="70" height="16" rx="8" fill="#dbe3ed"/><path d="M66 76h92v28H76l-10 9z" fill="#1b66dc"/><path d="M78 86h66M78 95h42" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M20 128h180l-10 14H30z" fill="#475f86"/>') };

  const roles = () => me.plan ? me.matches.filter(m => m.score >= 50 && !m.closed && m.mark !== "hidden") : [];
  const picked = () => roles().find(m => m.id === job);
  const fair = w => !/citizen|resident|sponsor|visa|clearance|itar|gpa|locat|relocat|far from|miles|commut|\bpay\b|unpaid/i.test(w); // same list as practice-rules.ts
  const real = () => S.done.filter(d => !d.redo), before = d => real().find(x => x.scenario === d.scenario && x.mode === d.mode && x.at < d.at);
  const date = iso => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const alone = () => note ? `<p class="msg bad" role="alert" style="margin:12px 0 0">${esc(note)}</p>` : "";
  const go = (v, sel = "h1, h2") => { view = v; draw(); const h = box.querySelector(sel); if (h) { h.tabIndex = h.tabIndex < 0 ? -1 : h.tabIndex; h.focus({ preventScroll: true }); } document.querySelector(".tabs").scrollIntoView(); };

  // ---- the top of the page while this tab is open ----
  function top() {
    const on = !box.hidden, d = on && view === "report" ? now : null; // the pictures carry the other screens, so only a report uses the dark banner
    $("hi").closest(".hello").hidden = on && !d; $("stats").hidden = on; $("s-stats").hidden = !d; if (!d) return;
    const last = real()[0], was = !d.redo && before(d);
    $("hi").textContent = `${d.score}. ${d.redo ? "Second try." : was ? d.score > was.score ? `Up ${d.score - was.score} from last time.` : d.score < was.score ? `Down ${was.score - d.score} from last time.` : "Same as last time." : "Your first score."}`;
    $("state").textContent = `${nameOf(d.scenario)}${d.role ? " for " + d.role : ""}, ${date(d.at)}.`;
    $("s-stats").innerHTML = [[S.voice ? S.left : TALKS.length, S.voice ? "Minutes left" : "Conversations"], [last ? last.score : "–", "Last score"], [S.sessions_now, "Sessions this month"]].map(([n, t]) => `<div><span class="num">${n}</span><span class="mono">${t}</span></div>`).join("");
  }

  // ---- the list ----
  const hero = (h, inner) => `<section class="room"><div class="pic">${room(LOOKS[0], true)}</div><div class="say"><h1>${h}</h1>${inner}</div></section>`;
  function home() {
    if (S.tier === "none") return sell();
    const o = S.open, scores = real(), k = scores[0], line = k ? scores.filter(d => d.scenario === k.scenario && d.mode === k.mode).slice(0, 5).reverse() : [];
    const resume = !o ? "" : `<section class="card s-open first"><div><h2 class="m">${o.mode === "voice" ? "Your last call was cut off" : "You left a session open"}</h2><p class="q">${esc(nameOf(o.scenario))}${o.role ? " for " + esc(o.role) : ""}. ${o.mode === "voice" ? "Clear it to start a new one." : "Pick it up, or throw it away and start fresh."}</p></div><div class="acts">${o.mode === "voice" ? "" : '<button type="button" class="blue" data-s="resume">Pick it up</button>'}<button type="button" class="line" data-s="drop">${o.mode === "voice" ? "Clear it" : "Throw it away"}</button></div></section>`;
    return resume + hero("Sit down before the real one.", '<button type="button" class="gold" data-s="setup" data-k="behavioral">Start the interview</button>') + alone() + `
    <div class="five">${TALKS.map(([key, t, , min]) => { const l = scores.find(d => d.scenario === key); return `<button type="button" data-s="setup" data-k="${key}">${ART[key]}<b>${t}</b><span>${l ? "Last score " + l.score : S.voice && min ? min + " min" : key === "message" ? "200 characters" : "Try it"}</span></button>`; }).join("")}</div>
    ${k ? `<section class="last"><p class="num" aria-label="Last score ${k.score}">${k.score}</p><div><h2 class="m">${esc(k.fix)}</h2><button type="button" class="text" data-s="read" data-id="${k.id}">See your last report</button></div>${line.length > 1 ? `<ul class="bars" aria-label="${esc(nameOf(k.scenario))} scores, oldest first">${line.map(d => `<li><span class="num">${d.score}</span><i style="height:${Math.round(d.score * .6)}px"></i>${date(d.at)}</li>`).join("")}</ul>` : ""}</section>` : ""}
    ${S.done.length ? `<section class="card"><h2 class="m">Past sessions</h2><ul class="mine">${S.done.map(d => `<li><div><b>${esc(nameOf(d.scenario))}${d.redo ? ", one question again" : ""}</b><span>${esc([d.role, d.company, date(d.at)].filter(Boolean).join(" · "))}</span></div><button type="button" class="line" data-s="read" data-id="${d.id}" aria-label="${d.score}, read it: ${esc(nameOf(d.scenario))}, ${date(d.at)}">${d.score}, read it</button></li>`).join("")}</ul></section>` : ""}
    <p class="hint">${S.voice ? `${S.left} of ${S.minutes} spoken minutes left. Typing uses none.` : ""}${S.trial_used ? " Your free week includes one session. The rest start with your first paid month." : ""}${S.until ? ` You have Skills until ${date(S.until)}.` : ""} We never score your accent, your voice or your nerves.</p>`;
  }

  // ---- one conversation, before it starts ----
  function setup() {
    const [key, t, what, min] = TALKS.find(x => x[0] === pick), m = picked(), gap = m && m.watch.find(fair), msg = key === "message";
    const chips = (name, legend, list, cur) => `<fieldset class="chips"><legend>${legend}</legend>${list.map(([k, t]) => `<label><input type="radio" name="${name}" value="${k}"${k === cur ? " checked" : ""}><span>${t}</span></label>`).join("")}</fieldset>`;
    return `<button type="button" class="text up" data-s="back"${busy ? " disabled" : ""}>All conversations</button><section class="card prep"><div>${key === "behavioral" ? room(LOOKS[0]) : ART[key]}<h1>${t}</h1><p class="lead">${what}</p>
      ${key !== "call" && !msg && m && (m.why.length || gap) ? `<p style="font-weight:600;margin-bottom:6px">Be ready to talk about</p><ul class="ask">${m.why[0] ? `<li>${esc(m.why[0])}</li>` : ""}${gap ? `<li>${esc(gap)}</li>` : ""}</ul>` : ""}</div><div>
      <div class="f"><label for="s-job">Practice for</label><select id="s-job"><option value="">The kind of role I want</option>${roles().map(x => `<option value="${esc(x.id)}"${x.id === job ? " selected" : ""}>${esc(x.title)}, ${esc(x.company)}</option>`).join("")}</select></div>
      ${S.voice && !msg ? chips("s-out", "How do you want to do it?", [["1", "Out loud"], ["", "Typed"]], out ? "1" : "") : ""}
      ${msg ? "" : `${chips("s-style", "Who's on the other side?", STYLES, style)}<p class="q" id="s-say" role="status" style="margin-bottom:18px">${STYLES.find(x => x[0] === style)[2]}</p>`}
      ${S.agreed ? "" : `<label class="toggle" style="padding-top:0"><input type="checkbox" id="s-agree"><span>I'm 18 or older<small>Your practice partner is an AI. We keep the words of each session so you can read your report, never a recording, and you can erase them anytime. <a href="/privacy.html">Privacy</a></small></span></label>`}
      <button type="button" class="blue wide" data-s="start" data-k="${key}"${busy ? " disabled" : ""}>${busy ? `<span class="spin"></span> Setting it up${msg ? "" : ", about 15 seconds"}` : msg ? "Write it" : S.voice && out ? `Start talking, ${min} minutes` : "Start"}</button>${alone()}</div></section>`;
  }
  let asking = false;
  function sell() {
    const plan = me.plan;
    return hero("Sit down before the real one.", !plan ? '<button type="button" class="gold" data-s="matches">Turn on premium first</button>' : asking ? "" : '<button type="button" class="gold" data-s="ask">Add Skills</button>') + `<ul class="five">${TALKS.map(([key, t, , min]) => `<li>${ART[key]}<b>${t}</b><span>${min ? min + " min" : "200 characters"}</span></li>`).join("")}</ul><section class="card" style="margin-top:28px"><h2>Add Skills to your plan</h2><p style="max-width:62ch">Practice interviews and calls with an AI partner that has read the posting and your résumé. You get a score, the one thing to change first, and a second try at the answer that needs it.${S.voice ? ` Includes ${S.minutes} spoken minutes a month.` : ""}</p>
      <p style="margin-top:14px"><b>${esc(S.price)} a month in all, plus any sales tax, until you cancel.</b> It replaces the $9.99 you pay now, and your matches and alerts stay. In a free week, you pay nothing until it ends. Otherwise a new month starts today, less what's left of the one you've paid for.</p>
      ${plan && asking ? `<div class="acts" style="margin-top:18px"><button type="button" class="blue" data-s="upgrade"${busy ? " disabled" : ""}>Yes, switch me to ${esc(S.price)} a month</button><button type="button" class="line" data-s="notnow">Not now</button></div>` : ""}${alone()}</section>`;
  }

  // ---- a typed session ----
  function typed() {
    const p = now, left = p.turns - p.lines.filter(l => l.who === "S").length, done = p.finished || left <= 0;
    if (p.scenario === "message") return `<section class="card stage"><header>${face(p.partner.name)}<div><h1>Write to ${esc(p.partner.name)}</h1><p>${p.role ? `Works on the team hiring for ${esc(p.role)} at ${esc(p.company)}.` : esc(p.brief)} Gets about forty of these a week.</p></div></header>
      <form><p class="q" style="margin:8px 0 16px">${p.role && p.brief ? esc(p.brief) + " " : ""}LinkedIn gives you 200 characters to say who you are, why them, and one small ask.</p><label for="s-text">Your note <span id="s-count"></span></label><textarea id="s-text" rows="5" maxlength="1500">${esc(p.draft || "")}</textarea>
      <div class="acts"><button class="blue"${busy ? " disabled" : ""}>${busy ? '<span class="spin"></span> Reading it' : "See if they'd answer"}</button><button type="button" class="text" data-s="leave">Leave</button></div>${alone()}</form></section>`;
    return `<section class="card stage"><header>${face(p.partner.name)}<div><h1>${esc(p.partner.name)}, ${esc(p.partner.job)}</h1><p>AI practice partner${p.role ? " for " + esc(p.role) : ""}</p></div><p>${done ? "That's the end" : left === 1 ? "Last answer" : `Up to ${left} more answers`}</p></header>
      <div class="log" role="log" aria-label="Your conversation" tabindex="0">${p.lines.map(l => `<div class="${l.who === "S" ? "me" : ""}"><b>${l.who === "S" ? "You" : esc(p.partner.name)}</b>${esc(l.text)}</div>`).join("")}${p.typing ? `<div><b>${esc(p.partner.name)}</b><span class="spin"></span> <span>Typing</span></div>` : ""}</div>
      ${p.worried ? `<div class="foot"><p>This session is closed, and it isn't scored. You can call or text <a href="tel:988">988</a> anytime in the US.</p><div class="acts"><button type="button" class="line" data-s="back">Back to Skills</button></div></div>`
        : `<form>${done ? "" : `<label for="s-text">Your answer</label><textarea id="s-text" rows="4" maxlength="3000"${p.typing ? " disabled" : ""}>${esc(p.draft || "")}</textarea>`}<div class="acts">${done ? "" : p.retry ? '<button type="button" class="blue" data-s="again">Try again</button>' : `<button class="blue"${p.typing ? " disabled" : ""}>Send</button>`}<button type="button" class="${done ? "blue" : "line"}" data-s="end"${busy || p.typing ? " disabled" : ""}>${busy ? '<span class="spin"></span> Scoring it, about 20 seconds' : done ? "Get my score" : "End and get my score"}</button><button type="button" class="text" data-s="leave">Leave</button></div>${alone()}</form>`}</section>`;
  }
  async function send(text) {
    const p = now; note = ""; p.retry = false; p.typing = true;
    if (text) { p.lines.push({ who: "S", text }); p.draft = ""; }
    draw(); bottom();
    try {
      const d = await post({ action: "say", id: p.id, text, n: p.lines.length - (text ? 1 : 0) });
      p.lines.push({ who: "I", text: d.text }); p.finished = d.finished; p.worried = d.worried; if (d.worried) S.open = null;
    } catch (x) { note = x.message; p.retry = p.lines.at(-1).who === "S"; }
    p.typing = false; if (view === "typed" && now === p) { draw(); bottom(); box.querySelector("#s-text, [data-s=again], [data-s=end], [data-s=back]")?.focus({ preventScroll: true }); }
  }
  const bottom = () => { const l = box.querySelector(".log"); if (l) l.scrollTop = l.scrollHeight; };
  async function finish(extra = {}) {
    const p = now; busy = true; note = ""; draw(); bottom();
    try {
      const d = await post({ action: "end", id: p.id, ...extra }); busy = false;
      if (d.short) { note = "That one was too short to score, so nothing was saved. Answer at least two questions next time."; now = null; await reload(); return go("home"); }
      report = d.report; now = d.session; await reload(); go("report");
    } catch (x) { busy = false; note = x.message; draw(); }
  }

  // ---- out loud: the browser talks to the voice service directly, on a call our server opened ----
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  function spoken() {
    const c = call, p = now;
    return `<section class="card stage"><div class="pic">${room(look(p.partner.name), false, "-128 90 1160 335")}</div><div class="voice"><h1>${esc(p.partner.name)}, ${esc(p.partner.job)}</h1><p class="q">AI practice partner${p.role ? " for " + esc(p.role) : ""}</p><div class="wave" aria-hidden="true">${"<i></i>".repeat(17)}</div><p class="cap" id="v-cap"></p><p class="q" id="v-say" role="status">${busy ? "Scoring it. This takes about 20 seconds." : c ? "Connecting" : "The call has ended."}</p>
      <div class="acts">${c ? '<button type="button" class="line" data-s="mute" aria-pressed="false">Mute</button><button type="button" class="line" data-s="caps" aria-pressed="true">Captions</button><button type="button" class="line" data-s="hang" style="background:#eef2f8;color:#07090d">End and get my score</button>' : busy ? "" : '<button type="button" class="line" data-s="score">Get my score</button><button type="button" class="line" data-s="leave">Leave</button>'}</div>${alone()}<p class="q" style="margin-top:28px"><span id="v-left">${clock(p.limit_s)}</span> left. We keep the words, not the recording.</p></div></section>`;
  }
  async function dial(p, mic) {
    const pc = new RTCPeerConnection(), ch = pc.createDataChannel("oai-events"), audio = new Audio(), c = call = { pc, ch, mic, audio, lines: [], caps: true, t0: 0 };
    audio.autoplay = true; mic.getTracks().forEach(t => pc.addTrack(t, mic)); pc.ontrack = e => { audio.srcObject = e.streams[0] || new MediaStream([e.track]); listen(audio.srcObject); };
    ch.onmessage = e => { let d; try { d = JSON.parse(e.data); } catch (x) { return; } hear(d); };
    pc.onconnectionstatechange = () => { if (call === c && c.t0 && ["failed", "closed"].includes(pc.connectionState)) hang(); };
    go("spoken"); 
    await pc.setLocalDescription(await pc.createOffer());
    await new Promise(ok => { if (pc.iceGatheringState === "complete") return ok(); pc.onicegatheringstatechange = () => pc.iceGatheringState === "complete" && ok(); setTimeout(ok, 3000); });
    const d = await post({ action: "connect", id: p.id, sdp: pc.localDescription.sdp });
    c.t0 = Date.now(); c.stop = c.t0 + p.limit_s * 1000; // our own clock: theirs may be set wrong
    await pc.setRemoteDescription({ type: "answer", sdp: d.sdp });
    c.tick = setInterval(() => { const s = Math.max(0, (c.stop - Date.now()) / 1000); if ($("v-left")) $("v-left").textContent = clock(s); if (!s) hang(); }, 500);
  }
  function hear(d) {
    const c = call; if (!c) return;
    if (d.type === "session.started") $("v-say").textContent = "Connected. Take the time you need to think.";
    const who = d.type === "session.input_transcript.delta" ? "S" : d.type === "session.output_transcript.delta" ? "I" : "";
    if (who) {
      const last = c.lines.at(-1), t = (d.start_ms ?? Date.now() - c.t0) / 1000, end = (d.end_ms ?? Date.now() - c.t0) / 1000;
      if (last && last.who === who) { last.text += d.delta; last.end = end; } else c.lines.push({ who, t, end, text: d.delta });
      if (c.caps && who === "I") $("v-cap").textContent = c.lines.at(-1).text.slice(-160).replace(/^\S*\s/, m => c.lines.at(-1).text.length > 160 ? "… " : m);
    }
    if (d.type === "session.closed") { c.closed = true; hang(); }
  }
  function listen(stream) { // the bars move with their voice
    const c = call, still = matchMedia("(prefers-reduced-motion: reduce)").matches; if (!c || still) return;
    try {
      const ac = c.ac = new AudioContext(), an = ac.createAnalyser(); an.fftSize = 64; ac.createMediaStreamSource(stream).connect(an); const v = new Uint8Array(an.frequencyBinCount);
      const step = () => { if (call !== c) return; an.getByteFrequencyData(v); box.querySelectorAll(".wave i").forEach((b, i) => { b.style.transform = `scaleY(${.1 + .9 * v[Math.abs(i - 8) + 1] / 255})`; }); requestAnimationFrame(step); }; step();
    } catch (e) {}
  }
  function close(c) { clearInterval(c.tick); c.mic.getTracks().forEach(t => t.stop()); try { c.pc.close(); } catch (e) {} c.ac?.close().catch(() => {}); if (call === c) call = null; }
  async function hang() {
    const c = call; if (!c || c.ending) return; c.ending = true;
    if (!c.closed && c.ch.readyState === "open") { c.ch.send(JSON.stringify({ type: "session.close" })); for (let i = 0; i < 20 && !c.closed; i++) await new Promise(r => setTimeout(r, 100)); }
    now.said = c.lines.map(l => ({ ...l, text: l.text.trim() })); close(c); finish({ lines: now.said });
  }
  addEventListener("pagehide", () => { if (call && call.t0) fetch(PRACTICE, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", "x-session": session }, body: JSON.stringify({ action: "end", id: now.id, lines: call.lines }) }); });
  addEventListener("beforeunload", e => { if (call) e.preventDefault(); });

  // ---- the report ----
  function read() {
    const r = report, p = now, s = r.stats, msg = p.scenario === "message";
    const facts = s.share ? `You talked ${s.share}% of the time, at ${s.pace} words a minute. Your longest answer was ${s.longest} seconds.` : msg ? "" : `Your answers averaged ${s.average} words. You said “I” ${s.i} ${s.i === 1 ? "time" : "times"} and “we” ${s.we} ${s.we === 1 ? "time" : "times"}.`;
    const again = r.redo ? `<button type="button" class="blue" data-s="redo">Try that question again</button>` : msg ? '<button type="button" class="blue" data-s="start" data-k="message" data-same="1">Write it again</button>' : p.scenario === "call" ? '<button type="button" class="blue" data-s="start" data-k="call" data-same="1">Try the call again</button>' : "";
    return `${msg && r.reply ? `<section class="card"><h2 class="m">Would ${esc(p.partner.name)} answer?</h2><p style="font-size:18px;max-width:64ch">${esc(r.reply)}</p></section>` : ""}
    <section class="card first"><h2>Change this first</h2><p>${esc(r.fix)}</p>${r.said ? `<div class="s2 even"><div class="card"><h3>What you ${p.mode === "voice" ? "said" : "wrote"}</h3><p>“${esc(r.said)}”</p></div><div class="card"><h3>The same facts, in a stronger order</h3><p>${esc(r.better)}</p></div></div>` : ""}
      ${r.redo ? `<p class="q" style="margin-top:16px">The question: “${esc(r.redo)}”</p>` : ""}<div class="acts">${busy ? '<button type="button" class="blue" disabled><span class="spin"></span> Setting it up</button>' : again}<button type="button" class="line" data-chap="${r.chapter}">Read “${esc(r.chapter_name)}” in the playbook</button></div>${alone()}</section>
    <section class="card"><h2>How you scored</h2>${r.levels.map(l => `<div class="crit"><h3>${esc(l.name)}</h3><div class="lv" role="img" aria-label="${l.level} out of 5">${[1, 2, 3, 4, 5].map(i => `<i${i <= l.level ? ' class="o"' : ""}></i>`).join("")}</div><div><p>${esc(l.why)}</p>${l.quotes.map(q => `<q>${esc(q)}</q>`).join("")}</div></div>`).join("")}</section>
    <div class="s2 even">${r.resume_add && !p.added ? `<section class="card"><h2 class="m">Put this on your résumé</h2><p style="margin-bottom:6px">You said something true and specific that your résumé leaves out:</p><p style="margin-bottom:16px"><b>${esc(r.resume_add.line)}</b></p><div class="acts"><button type="button" class="blue" data-s="add">Add it to my profile</button><button type="button" class="line" data-s="skip">That's not right</button></div></section>` : ""}
    <section class="card"><h2 class="m">Keep doing this</h2><p>${esc(r.best)}</p>${facts ? `<p class="q" style="margin-top:12px">${facts}</p>` : ""}</section></div>
    <div class="acts" style="margin-top:20px"><button type="button" class="line" data-s="back">Back to Skills</button><button type="button" class="text" data-s="erase">${asking ? "Yes, erase this session" : "Erase this session"}</button></div>
    <p class="hint">Scores come from AI reading the transcript. It can miss things, and a score doesn't predict whether you'll get an offer.</p>`;
  }

  // ---- drawing and clicks ----
  function draw() { box.innerHTML = (view === "typed" ? typed : view === "spoken" ? spoken : view === "report" ? read : view === "setup" ? setup : home)(); if ($("s-count")) tally(); top(); }
  const tally = () => { const n = $("s-text").value.length; $("s-count").className = n > 200 ? "over" : ""; $("s-count").textContent = `${n} of 200 characters`; };
  async function reload() { try { const d = await post({ action: "home" }); if (d.show) S = d; } catch (e) {} }
  async function start(body) {
    if (busy) return; note = ""; let mic = null; const voice = body.scenario !== "message" && S.voice && out;
    if (!S.agreed && !$("s-agree")?.checked) { note = "Tick the box that says you're 18 or older first."; draw(); return $("s-agree")?.focus(); }
    busy = true; draw();
    try {
      if (voice) mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).catch(() => { throw new Error("We can't hear you. Allow the microphone for this site, or choose Typed."); });
      const d = await post({ action: "start", mode: voice ? "voice" : "text", agree: true, ...body });
      S.agreed = true; busy = false; asking = false; now = { ...d.session, lines: d.lines };
      if (voice) return await dial(now, mic);
      go("typed", "#s-text");
    } catch (x) {
      busy = false; note = x.message; mic?.getTracks().forEach(t => t.stop()); if (call) close(call);
      if (!me) return; await reload(); if (view !== "report") view = S.open ? "home" : "setup"; draw(); box.querySelector("[role=alert]")?.scrollIntoView({ block: "center" });
    }
  }
  const acts = {
    start: b => start({ scenario: b.dataset.k, ...(b.dataset.same ? { style: now.style, job_id: roles().some(m => m.id === job) ? job : null } : { style, job_id: job }) }),
    redo: () => start({ redo: now.id }),
    async resume() { const d = await post({ action: "report", id: S.open.id }); note = ""; now = { ...d.session, lines: d.lines, retry: d.lines.at(-1)?.who === "S" }; go("typed", "#s-text, [data-s=again]"); bottom(); },
    async drop() { await post({ action: "drop", id: S.open.id }); note = ""; await reload(); go("home"); },
    async read(b) { const d = await post({ action: "report", id: b.dataset.id }); note = ""; asking = false; now = d.session; report = d.report; go("report"); },
    again: () => send(""), end: () => finish(), hang, score: () => finish({ lines: now.said }),
    async leave() { note = ""; now = null; await reload(); go("home"); },
    back: () => { note = ""; asking = false; go("home"); },
    mute(b) { const t = call.mic.getAudioTracks()[0]; t.enabled = !t.enabled; b.setAttribute("aria-pressed", !t.enabled); b.textContent = t.enabled ? "Mute" : "Unmute"; if (call.ch.readyState === "open") call.ch.send(JSON.stringify({ type: `session.input_audio.${t.enabled ? "unmute" : "mute"}` })); $("v-say").textContent = t.enabled ? "They can hear you." : "You're muted."; },
    caps(b) { call.caps = !call.caps; b.setAttribute("aria-pressed", call.caps); $("v-cap").textContent = ""; },
    async erase() { if (!asking) { asking = true; draw(); return box.querySelector("[data-s=erase]").focus(); } asking = false; S = await post({ action: "erase", id: now.id }); now = null; go("home"); },
    skip: () => { now.added = true; draw(); },
    add() { // into the profile editor, so they read it and press Save themselves
      const { title, line } = report.resume_add; keep(); let i = blocks.findIndex(b => b.title && b.title.toLowerCase() === title.toLowerCase());
      if (i < 0) i = blocks.push({ kind: "project", title, org: "", dates: "", text: "" }) - 1;
      blocks[i].text = [blocks[i].text, line].filter(Boolean).join("\n"); editing = i; now.added = true; draw(); tab("p"); drawBlocks(); changed(); $("b-text").scrollIntoView({ block: "center" }); $("b-text").focus({ preventScroll: true });
    },
    matches: () => { tab("m"); }, ask: () => { asking = true; note = ""; draw(); box.querySelector("[data-s=upgrade]").focus(); }, notnow: () => { asking = false; draw(); },
    async upgrade() { busy = true; draw(); try { S = await post({ action: "upgrade" }); asking = false; } finally { busy = false; } go("home"); },
    practice(b) { job = b.dataset.id; pick = "behavioral"; note = ""; now = null; tab("s"); go("setup"); },
    setup(b) { pick = b.dataset.k; note = ""; go("setup"); },
  };
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-s]"); if (!b || b.disabled) return;
    try { await acts[b.dataset.s](b); } catch (x) { if (me) { note = x.message; draw(); } }
  });
  // "Go back to the regular plan" sits in the Account menu
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-down]"); if (!b) return;
    if (b.dataset.down === "ask") { b.dataset.down = "yes"; b.textContent = "Yes, take Skills off"; return; }
    b.disabled = true;
    try { S = await post({ action: "downgrade" }); draw(); drawPlan(); say("plan-msg", `Done. You keep Skills until ${date(S.until)}.`, "good"); } catch (x) { b.disabled = false; say("plan-msg", x.message, "bad"); }
  });
  box.addEventListener("submit", e => {
    e.preventDefault(); const text = $("s-text")?.value.trim(); if (!text || now.typing || busy) return;
    now.draft = text; now.scenario === "message" ? finish({ text }) : send(text);
  });
  box.addEventListener("input", e => { if (e.target.id === "s-text") { now.draft = e.target.value; if ($("s-count")) tally(); } });
  box.addEventListener("change", e => {
    const t = e.target, at = t.name && `[name="${t.name}"]:checked`, ok = $("s-agree")?.checked;
    if (t.id === "s-job") job = t.value || null; else if (t.name === "s-style") style = t.value; else if (t.name === "s-out") out = !!t.value; else return;
    note = ""; draw(); if (ok && $("s-agree")) $("s-agree").checked = true; box.querySelector(at || "#s-job").focus({ preventScroll: true });
  });

  $("t-s").hidden = false; job = roles()[0]?.id ?? null; draw();
  return {
    top, set(d) { S = d; draw(); },
    price: () => S.tier !== "none" && !S.until && S.paid ? S.price : "",
    plan: state => S.paid && !S.until && ["active", "trial"].includes(state) ? `<button type="button" class="line" data-down="ask">Go back to the $9.99 plan</button><p style="margin:8px 0 0">You'd keep Skills until your next charge.</p>` : "",
    box: m => S.tier === "none" ? "" : `<div class="reach"><b>Practice for this role</b><p>${(l => l ? `Your last session for it scored ${l.score}.` : "An interview built from this posting and your résumé.")(real().find(d => d.role === m.title && d.company === m.company))}</p><button type="button" class="line" data-s="practice" data-id="${esc(m.id)}" aria-label="Practice the interview: ${esc(m.title)}">Practice the interview</button></div>`,
  };
})();
drawMatches(); // now with "Practice for this role" on the strong ones
