// The Skills tab of the account page: pick a conversation, have it (typed or out loud), read the report.
// The page loads this only for students who have the tab, and shares its helpers ($, esc, api, tab, me, blocks). Server: delivery/practice/.
skills = (() => {
  const TALKS = [ // key, name, what it is, spoken minutes, button when typed
    ["behavioral", "Behavioral interview", "“Tell me about a time…” with follow-ups when your answer is missing something.", 10],
    ["call", "Informational call", "They have the kind of job you want. Learn what makes a candidate competitive, without asking for a job.", 10],
    ["screen", "Recruiter phone screen", "The quick first call: who you are, why this role, when you can start.", 5],
    ["project", "Walk me through a project", "Someone in your field picks one thing on your résumé and keeps asking why.", 15],
    ["message", "LinkedIn message", "Write to a person who gets forty of these. See if they would answer, and why.", 0]];
  const STYLES = [["friendly", "Friendly", "Warm and patient. Good for a first try."], ["neutral", "Neutral", "Polite and hard to read, like most first interviews."], ["rushed", "In a rush", "Has another meeting in ten minutes. Get to the point."], ["skeptical", "Skeptical", "Asks for proof of what you say you did."]];
  const label = (key, min) => key === "message" ? "Write one" : S.voice && out ? min + " min" : "Practice";
  const nameOf = k => TALKS.find(t => t[0] === k)[1], box = $("p-s"), post = b => api(b, PRACTICE);
  let S = window.SKILLS, style = "neutral", out = S.voice, job = null, view = "home", now = null, report = null, call = null, busy = false, note = "";
  $("stats").insertAdjacentHTML("afterend", '<div class="stats" id="s-stats" hidden></div>');

  const roles = () => me.plan ? me.matches.filter(m => m.score >= 50 && !m.closed && m.mark !== "hidden") : [];
  const picked = () => roles().find(m => m.id === job);
  const fair = w => !/citizen|resident|sponsor|visa|clearance|itar|gpa|locat|relocat|far from|miles|commut|\bpay\b|unpaid/i.test(w); // same list as practice-rules.ts
  const real = () => S.done.filter(d => !d.redo), before = d => real().find(x => x.scenario === d.scenario && x.mode === d.mode && x.at < d.at);
  const date = iso => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const alone = () => note ? `<p class="msg bad" role="alert" style="margin:12px 0 0">${esc(note)}</p>` : "";
  const go = (v, sel = "h2") => { view = v; draw(); const h = box.querySelector(sel); if (h) { h.tabIndex = h.tabIndex < 0 ? -1 : h.tabIndex; h.focus({ preventScroll: true }); } document.querySelector(".tabs").scrollIntoView(); };

  // ---- the top of the page while this tab is open ----
  function top() {
    const on = !box.hidden; $("stats").hidden = on; $("s-stats").hidden = !on || S.tier === "none"; if (!on) return;
    const last = real()[0], d = view === "report" && now, was = d && !d.redo && before(d);
    $("hi").textContent = d ? `${d.score}. ${d.redo ? "Second try." : was ? d.score > was.score ? `Up ${d.score - was.score} from last time.` : d.score < was.score ? `Down ${was.score - d.score} from last time.` : "Same as last time." : "Your first score."}` : S.voice ? "Practice out loud before it counts." : "Practice before it counts.";
    $("state").textContent = d ? `${nameOf(d.scenario)}${d.role ? " for " + d.role : ""}, ${date(d.at)}.` : "Interviews and calls built from your matches and your résumé, with a score and one thing to fix.";
    $("s-stats").innerHTML = [[S.voice ? S.left : TALKS.length, S.voice ? "Minutes left" : "Conversations"], [last ? last.score : "–", "Last score"], [S.sessions_now, "Sessions this month"]].map(([n, t]) => `<div><span class="num">${n}</span><span class="mono">${t}</span></div>`).join("");
  }

  // ---- the list ----
  function home() {
    if (S.tier === "none") return sell();
    const m = picked(), gap = m && m.watch.find(fair), o = S.open;
    const resume = !o ? "" : `<section class="card s-open first"><div><h2 class="m">${o.mode === "voice" ? "Your last call was cut off" : "You left a session open"}</h2><p class="q">${esc(nameOf(o.scenario))}${o.role ? " for " + esc(o.role) : ""}. ${o.mode === "voice" ? "Clear it to start a new one." : "Pick it up, or throw it away and start fresh."}</p></div><div class="acts">${o.mode === "voice" ? "" : '<button type="button" class="blue" data-s="resume">Pick it up</button>'}<button type="button" class="line" data-s="drop">${o.mode === "voice" ? "Clear it" : "Throw it away"}</button></div></section>`;
    const chips = (name, legend, list, cur) => `<fieldset class="chips"><legend>${legend}</legend>${list.map(([k, t]) => `<label><input type="radio" name="${name}" value="${k}"${k === cur ? " checked" : ""}><span>${t}</span></label>`).join("")}</fieldset>`;
    const scores = real(), k = scores[0], line = k ? scores.filter(d => d.scenario === k.scenario && d.mode === k.mode).slice(0, 5).reverse() : [];
    return resume + `<div class="s2"><section class="card"><h2>${m ? "Interview for " + esc(m.title) : "Set up your practice"}</h2>
      <p class="q" style="margin-bottom:16px">${m ? `Your ${m.score} match at ${esc(m.company)}. It uses that posting and your résumé.` : "Pick one of your matches, and the questions come from that posting."}</p>
      <div class="f"><label for="s-job">Practice for</label><select id="s-job"><option value="">The kind of role I want</option>${roles().map(x => `<option value="${esc(x.id)}"${x.id === job ? " selected" : ""}>${esc(x.title)}, ${esc(x.company)}</option>`).join("")}</select></div>
      ${m && (m.why.length || gap) ? `<p style="font-weight:600;margin-bottom:6px">Be ready to talk about</p><ul class="ask">${m.why[0] ? `<li>${esc(m.why[0])}</li>` : ""}${gap ? `<li>${esc(gap)}</li>` : ""}</ul>` : ""}
      ${S.voice ? chips("s-out", "How do you want to do it?", [["1", "Out loud"], ["", "Typed"]], out ? "1" : "") : ""}
      ${chips("s-style", "Who's on the other side?", STYLES, style)}<p class="q" id="s-say" role="status" style="margin-bottom:18px">${STYLES.find(x => x[0] === style)[2]}</p>
      ${S.agreed ? "" : `<label class="toggle" style="padding-top:0"><input type="checkbox" id="s-agree"><span>I'm 18 or older<small>Your practice partner is an AI. We keep the words of each session so you can read your report, never a recording, and you can erase them anytime. <a href="/privacy.html">Privacy</a></small></span></label>`}
      <div class="acts"><button type="button" class="blue" data-s="start" data-k="behavioral"${busy ? " disabled" : ""}>${busy ? '<span class="spin"></span> Setting it up, about 15 seconds' : S.voice && out ? "Start a 10-minute interview" : "Start the interview"}</button></div>${alone()}</section>
    <section class="card"><h2 class="m">Your scores</h2>${line.length ? `<p class="q">${esc(nameOf(k.scenario))}, scored the same way each time.</p><ul class="bars">${line.map(d => `<li><span class="num">${d.score}</span><i style="height:${Math.round(d.score * .8)}px"></i>${date(d.at)}</li>`).join("")}</ul><div class="tip"><b>Work on this next</b>${esc(k.fix)} <button type="button" class="text" data-s="read" data-id="${k.id}">See your last report</button></div>`
      : `<p class="q">Finish a session and your score shows up here. Five things count, the same five every time, so you can see yourself improve.</p><div class="tip"><b>What it never scores</b>Your accent, your voice or your nerves. And a practice score never changes your matches.</div>`}</section></div>
    <section class="card"><h2>Pick a conversation</h2>${TALKS.map(([key, t, what, min]) => { const l = scores.find(d => d.scenario === key); return `<div class="s-row"><div><h3>${t}</h3><p class="q">${what}</p></div><p class="ls q">${l ? "Last score " + l.score : "Not tried yet"}</p><button type="button" class="line" data-s="start" data-k="${key}"${busy ? " disabled" : ""} aria-label="${label(key, min)}: ${t}">${label(key, min)}</button></div>`; }).join("")}</section>
    ${S.done.length ? `<section class="card"><h2 class="m">Past sessions</h2><ul class="mine">${S.done.map(d => `<li><div><b>${esc(nameOf(d.scenario))}${d.redo ? ", one question again" : ""}</b><span>${esc([d.role, d.company, date(d.at)].filter(Boolean).join(" · "))}</span></div><button type="button" class="line" data-s="read" data-id="${d.id}" aria-label="${d.score}, read it: ${esc(nameOf(d.scenario))}, ${date(d.at)}">${d.score}, read it</button></li>`).join("")}</ul></section>` : ""}
    <p class="hint">Practice partners are AI and made up. ${S.voice ? `You have ${S.left} of ${S.minutes} spoken minutes left. Unused minutes don't carry over. Typing uses none.` : ""}${S.trial_used ? " Your free week includes one session. The rest start with your first paid month." : ""}${S.until ? ` You have Skills until ${date(S.until)}.` : ""}</p>`;
  }
  let asking = false;
  function sell() {
    const plan = me.plan;
    return `<section class="card"><h2>Add Skills to your plan</h2><p style="max-width:62ch">Practice interviews and calls with an AI partner that has read the posting and your résumé. You get a score, the one thing to change first, and a second try at the answer that needs it.${S.voice ? ` Includes ${S.minutes} spoken minutes a month.` : ""}</p>
      <p style="margin-top:14px"><b>${esc(S.price)} a month in all, plus any sales tax, until you cancel.</b> It replaces the $9.99 you pay now, and your matches and alerts stay. In a free week, you pay nothing until it ends. Otherwise a new month starts today, less what's left of the one you've paid for.</p>
      <div class="acts" style="margin-top:18px">${!plan ? '<button type="button" class="blue" data-s="matches">Turn on premium first</button>' : asking ? `<button type="button" class="blue" data-s="upgrade"${busy ? " disabled" : ""}>Yes, switch me to ${esc(S.price)} a month</button><button type="button" class="line" data-s="notnow">Not now</button>` : '<button type="button" class="blue" data-s="ask">Add Skills</button>'}</div>${alone()}</section>`;
  }

  // ---- a typed session ----
  function typed() {
    const p = now, left = p.turns - p.lines.filter(l => l.who === "S").length, done = p.finished || left <= 0;
    if (p.scenario === "message") return `<section class="card stage"><header><div><h2>Write to ${esc(p.partner.name)}</h2><p>${p.role ? `Works on the team hiring for ${esc(p.role)} at ${esc(p.company)}.` : esc(p.brief)} Gets about forty of these a week.</p></div></header>
      <form><p class="q" style="margin:8px 0 16px">${p.role && p.brief ? esc(p.brief) + " " : ""}LinkedIn gives you 200 characters to say who you are, why them, and one small ask.</p><label for="s-text">Your note <span id="s-count"></span></label><textarea id="s-text" rows="5" maxlength="1500">${esc(p.draft || "")}</textarea>
      <div class="acts"><button class="blue"${busy ? " disabled" : ""}>${busy ? '<span class="spin"></span> Reading it' : "See if they'd answer"}</button><button type="button" class="text" data-s="leave">Leave</button></div>${alone()}</form></section>`;
    return `<section class="card stage"><header><div><h2>${esc(p.partner.name)}, ${esc(p.partner.job)}</h2><p>AI practice partner${p.role ? " for " + esc(p.role) : ""}</p></div><p>${done ? "That's the end" : left === 1 ? "Last answer" : `Up to ${left} more answers`}</p></header>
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
    return `<section class="card stage"><div class="voice"><h2>${esc(p.partner.name)}, ${esc(p.partner.job)}</h2><p class="q">AI practice partner${p.role ? " for " + esc(p.role) : ""}</p><div class="wave" aria-hidden="true">${"<i></i>".repeat(17)}</div><p class="cap" id="v-cap"></p><p class="q" id="v-say" role="status">${busy ? "Scoring it. This takes about 20 seconds." : c ? "Connecting" : "The call has ended."}</p>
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
  function draw() { box.innerHTML = (view === "typed" ? typed : view === "spoken" ? spoken : view === "report" ? read : home)(); if ($("s-count")) tally(); top(); }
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
      if (!me) return; await reload(); if (view !== "report") view = "home"; draw();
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
    practice(b) { job = b.dataset.id; note = ""; now = null; view = "home"; tab("s"); go("home"); },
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
