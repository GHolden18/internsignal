const { chromium } = require('playwright');
const path = require('path');
const root = '/home/user/internsignal/docs';
(async () => {
  const b = await chromium.launch();
  async function page(vp, state) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.route('https://internsignal.com/**', r => {
      const u = new URL(r.request().url()); let f = u.pathname === '/' ? '/index.html' : u.pathname;
      r.fulfill({ path: path.join(root, f) });
    });
    await p.route('**/functions/v1/referral**', r => {
      const m = r.request().method();
      if (m === 'POST') return r.fulfill({ json: { ok: true, student: true }, headers: { 'Access-Control-Allow-Origin': '*' } });
      r.fulfill({ json: state, headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    return p;
  }
  const desk = { width: 1280, height: 860 }, phone = { width: 390, height: 844 };
  // 1. Friend lands on the site from an invite link
  for (const [vp, name] of [[desk, 'desk'], [phone, 'phone']]) {
    const p = await page(vp, { enabled: true });
    await p.goto('https://internsignal.com/?ref=feiojk'); await p.waitForTimeout(1500);
    await p.screenshot({ path: `friend-landing-${name}.png` });
    await p.locator('#refer').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    await p.locator('#refer').screenshot({ path: `refer-strip-${name}.png` });
  }
  // 2. Inviter's progress page
  for (const [vp, name] of [[desk, 'desk'], [phone, 'phone']]) {
    let p = await page(vp, { enabled: true, needed: 3, counted: 1, pending: 1, reward: null });
    await p.goto('https://internsignal.com/invite.html?ref=feiojk'); await p.waitForTimeout(1200);
    await p.screenshot({ path: `progress-${name}.png`, fullPage: true });
    p = await page(vp, { enabled: true, needed: 3, counted: 3, pending: 0, reward: { ends_at: '2027-01-19T21:00:00Z', active: true } });
    await p.goto('https://internsignal.com/invite.html?ref=feiojk'); await p.waitForTimeout(1200);
    await p.screenshot({ path: `unlocked-${name}.png`, fullPage: true });
  }
  // 3. Switch off: nothing shows
  const p = await page(desk, { enabled: false });
  await p.goto('https://internsignal.com/?ref=feiojk'); await p.waitForTimeout(1200);
  await p.screenshot({ path: 'off-desk.png' });
  await b.close();
})();
