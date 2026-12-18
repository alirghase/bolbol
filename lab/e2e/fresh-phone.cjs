/**
 * "Fresh phone, no keys" end-to-end test (Playwright, Chromium, 390×844).
 *
 * Bolbol must never dead-end. From a clean install it:
 *   1. opens every round on Today and fails on a page error, a red error box, or a screen with
 *      nothing to press (each round must offer a real action or a one-tap key setup);
 *   2. does a whole Daily Three (the story ladder: 4 spoken steps) with NO keys at all: speak (fake
 *      microphone), stop, type what you said when the browser heard nothing, and get your words a minute;
 *   3. with only a Claude key (the learner's setup; Claude mocked from each request's schema), does a
 *      whole Daily Three to the Tehrani version and fixes, saves, retells it and sees the comparison,
 *      then a typed Sara turn, the Family Map, a typed mission rehearsal with goal ticks, Fix ×3 and the hard run, a typed Debrief retell, a Daftar entry
 *      and a Listening dialogue, as an iPhone.
 * Run after `pnpm build`:  pnpm e2e:fresh
 * Uses the Playwright that ships with the environment, or NODE_PATH in CI (no project dependency, D-36).
 */
const { chromium, devices } = require('playwright');
const { fake } = require('./fake-claude.cjs');
const { cpSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { spawn } = require('node:child_process');

const LAB = resolve(__dirname, '..');
const PORT = 4323;
const BASE = `http://localhost:${PORT}/`;
mkdirSync(resolve(LAB, 'dist/phrases'), { recursive: true });
// The phrase deck's files, as the deploy copies them to phrases/ (pages.yml).
for (const f of ['index.html', 'base.json', 'core.json', 'glossary.json', 'idioms.json', 'chips.json', 'icon.png', 'weeks', 'vendor', 'sw.js', 'manifest.json'])
  try { cpSync(resolve(LAB, '..', f), resolve(LAB, 'dist/phrases', f), { recursive: true }); } catch { /* optional file */ }


const failures = [];
const fail = (where, what) => failures.push(`${where}: ${what}`);

async function newPage(browser) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', permissions: ['microphone'] });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date('2026-12-16T09:00:00Z') });
  page.errs = [];
  page.on('pageerror', (e) => page.errs.push(`pageerror: ${e.message}`));
  // Every network call to a paid API with no key would be a bug; with a key, Claude is mocked.
  await page.route(/api\.anthropic\.com/, (r) => {
    const body = JSON.parse(r.request().postData() || '{}');
    if (body.stream) {
      const ev = (e, d) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`;
      return r.fulfill({ status: 200, contentType: 'text/event-stream', body:
        ev('message_start', { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } })
        + ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
        + ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'سلام! خوبی؟ امروز چی‌کار کردی؟' } })
        + ev('content_block_stop', { type: 'content_block_stop', index: 0 })
        + ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 10 } })
        + ev('message_stop', { type: 'message_stop' }) });
    }
    const fmt = body.output_config?.format;
    const text = fmt ? JSON.stringify(fake(fmt.schema, fmt.schema.$defs || fmt.schema.definitions || {})) : 'ok';
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }) });
  });
  await page.route(/api\.openai\.com|cognitive\.microsoft\.com|stt\.speech\.microsoft\.com/, (r) => r.fulfill({ status: 401, body: 'no key' }));
  return page;
}

const redBoxes = (page) => page.locator('.error-box:visible').allInnerTexts();

async function seedClaudeKey(page) {
  await page.goto(BASE + '#/');
  await page.waitForTimeout(800);
  await page.evaluate(async () => {
    const dbs = await indexedDB.databases();
    const name = dbs.map((d) => d.name).find((n) => n && /bolbol|lab/i.test(n)) ?? dbs[0].name;
    await new Promise((res, rej) => {
      const open = indexedDB.open(name);
      open.onsuccess = () => {
        const tx = open.result.transaction('settings', 'readwrite');
        tx.objectStore('settings').put({ key: 'settings', value: { keys: { anthropic: 'sk-ant-e2e' } } });
        tx.oncomplete = () => { open.result.close(); res(); };
        tx.onerror = () => rej(tx.error);
      };
      open.onerror = () => rej(open.error);
    });
  });
  await page.reload(); // load the app again so it reads the key
  await page.waitForTimeout(800);
}

/** A milestone celebration can cover the screen after saving (fast typed "speech" sets one off): close it. */
async function closeCelebration(page) {
  // Several milestones can queue up after one save: close them all.
  for (let i = 0; i < 6; i++) {
    const b = page.getByRole('button', { name: 'Lovely' });
    if (!(await b.isVisible().catch(() => false))) return;
    await b.click(); await page.waitForTimeout(400);
  }
}

/** Click, closing any milestone celebration that pops up over the button first (they arrive a moment after a save). */
async function tap(page, loc) {
  for (let i = 0; i < 4; i++) {
    await closeCelebration(page);
    try { await loc.click({ timeout: 5000 }); return; } catch (e) { if (i === 3) throw e; }
  }
}

/** Speak each step for 2 s and stop; returns false (after logging) if recording never started. */
async function speakSteps(page, where, n) {
  for (let i = 0; i < n; i++) {
    await closeCelebration(page);
    await tap(page, page.getByRole('button', { name: i === 0 ? /^Start$/ : new RegExp(`^Start step ${i + 1}$`) }));
    await page.waitForTimeout(2000);
    for (const t of await redBoxes(page)) fail(where, `while recording step ${i + 1}: ${t}`);
    const stopBtn = page.getByRole('button', { name: /^Done$|Stop early/ });
    if (!(await stopBtn.isVisible().catch(() => false))) {
      fail(where, `recording never started at step ${i + 1}: ${(await page.locator('main, body').first().innerText()).slice(0, 300).replace(/\n+/g, ' | ')}`);
      return false;
    }
    await tap(page, stopBtn);
    await page.waitForTimeout(900);
  }
  await page.waitForTimeout(1600);
  return true;
}

/** Type what you said in every step the browser didn't hear, then measure. */
async function typeIfAsked(page) {
  if (!(await page.getByText('What did you say?').isVisible())) return;
  const said = ['دیروز گم شدم', 'اول رفتم ایستگاه. بعدش قطار نیومد', 'ولی یه نفر کمکم کرد چون مهربون بود', 'دیروز اول رفتم ایستگاه، بعدش قطار نیومد، ولی یه خانمی کمکم کرد. آخرش رسیدم خونه'];
  const boxes = page.locator('textarea');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).fill(said[i] ?? said[3]);
  await page.getByRole('button', { name: 'Measure it' }).click();
  await page.waitForTimeout(2500);
}

/** The Daily Three story ladder from Today: 4 steps, typed if the browser heard nothing. Returns the final screen text. */
async function dailyThree(page, where) {
  await page.goto(BASE + '#/more');
  await page.waitForTimeout(900);
  const href = await page.locator('a[href="#/tool/mirror/story"]').first().getAttribute('href').catch(() => null);
  if (href !== '#/tool/mirror/story') fail(where, 'More has no Daily Three link that opens the story ladder');
  await page.goto(BASE + '#/tool/mirror/story');
  await page.waitForTimeout(700);
  for (const t of await redBoxes(page)) fail(where, `start screen shows an error: ${t}`);
  if (!/EVERY STORY HAS 4 PARTS/i.test(await page.locator('body').innerText())) fail(where, 'start screen has no 4-part story frame');
  await page.getByRole('button', { name: 'Start the ladder' }).click(); // makes the session
  await page.waitForTimeout(800);
  if (!/STEP 1 OF 4[\s\S]*One sentence/i.test(await page.locator('body').innerText())) fail(where, 'step 1 does not ask for one sentence');
  if (!(await speakSteps(page, where, 4))) return '';
  await typeIfAsked(page);
  for (const t of await redBoxes(page)) fail(where, `after speaking: ${t}`);
  const body = await page.locator('body').innerText();
  if (/Something went wrong/.test(body)) fail(where, 'shows "Something went wrong"');
  if (!/Words a minute|wpm/i.test(body)) fail(where, 'never showed your words a minute');
  return body;
}

(async () => {
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: LAB, stdio: 'ignore', detached: true });
  // Wait for the preview server (up to 20 s) rather than a fixed sleep.
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(BASE)).ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  let rounds = 0;
  let startRounds = 0;
  try {
    // 1. Every round on Today, no keys.
    const page = await newPage(browser);
    await page.goto(BASE + '#/');
    await page.waitForTimeout(1200);
    // Today is three modes and the stage card (B3); every one must open with no keys.
    const links = [...new Set(await page.locator('main a.today-mode, main a.stage-card').evaluateAll((as) => as.map((a) => a.getAttribute('href'))))].filter((h) => h !== 'phrases/');
    if (links.length < 3) fail('Today', `only ${links.length} modes found`);
    for (const h of links) {
      page.errs = [];
      await page.goto(BASE + (h.startsWith('#') ? h : h));
      await page.waitForTimeout(1000);
      rounds++;
      for (const t of await redBoxes(page)) fail(h, `error box: ${t}`);
      const actions = await page.locator('main button:visible:not([disabled]), main a.btn:visible, button.btn:visible:not([disabled]), a.btn:visible').count();
      if (!actions) fail(h, 'nothing to press: a dead end');
      if (/Something went wrong|^Not found/m.test(await page.locator('body').innerText())) fail(h, 'error screen');
      for (const e of page.errs) fail(h, e);
    }
    await page.context().close();

    // 2. Daily Three end to end with no keys at all.
    const p2 = await newPage(browser);
    await dailyThree(p2, 'Daily Three, no keys');
    for (const e of p2.errs) fail('Daily Three, no keys', e);
    await p2.context().close();

    // 3. Daily Three with only a Claude key (the learner's real setup): through to the fixes and save.
    const p3 = await newPage(browser);
    await seedClaudeKey(p3);
    const body = await dailyThree(p3, 'Daily Three, Claude key only');
    if (!/How a Tehrani would tell it[\s\S]*Your 3 fixes/.test(body)) fail('Daily Three, Claude key only', `never showed the Tehrani version and fixes: ${body.slice(0, 400).replace(/\n+/g, ' | ')}`);
    for (const e of p3.errs) fail('Daily Three, Claude key only', e);
    await p3.screenshot({ path: resolve(LAB, 'dist/e2e-daily-three.png'), fullPage: true });
    // Save the cards, then the retell: one 3-minute telling with last time's fixes to hand, and a comparison.
    try {
      await closeCelebration(p3);
      await tap(p3, p3.getByRole('button', { name: /and finish|Finish without cards/ }));
      await p3.waitForTimeout(1200);
      await closeCelebration(p3);
      await tap(p3, p3.getByRole('button', { name: 'Tell it again now' }));
      await p3.waitForTimeout(1000);
      if (!/YOUR FIXES FROM LAST TIME/i.test(await p3.locator('body').innerText())) fail('Daily Three retell', 'retell screen does not show last time\'s fixes');
      if (await speakSteps(p3, 'Daily Three retell', 1)) {
        await typeIfAsked(p3);
        await closeCelebration(p3);
        const rb = await p3.locator('body').innerText();
        for (const t of await redBoxes(p3)) fail('Daily Three retell', `error box: ${t}`);
        if (!/YOUR RETELL[\s\S]*First telling:/i.test(rb)) fail('Daily Three retell', `no comparison with the first telling: ${rb.slice(0, 300).replace(/\n+/g, ' | ')}`);
        await p3.screenshot({ path: resolve(LAB, 'dist/e2e-daily-three-retell.png'), fullPage: true });
        await closeCelebration(p3);
        await tap(p3, p3.getByRole('button', { name: /and finish|Finish without cards/ }));
        await p3.waitForTimeout(1200);
        await closeCelebration(p3);
      }
    } catch (e) { fail('Daily Three retell', `couldn't finish: ${String(e.message).split('\n')[0]}`); }

    // Scores against your own baseline (build 2): after one Daily Three, Me says how many days are left.
    await p3.goto(BASE + '#/me'); await p3.waitForTimeout(1200);
    if (!/Daily Three scores[\s\S]*baseline comes after 6 more Daily Three days \(1 of 7 done\)/.test(await p3.locator('body').innerText())) fail('Scores', `Me does not count down to the baseline: ${(await p3.locator('main').innerText()).slice(0, 300).replace(/\n+/g, ' | ')}`);

    const round = async (where, fn, expect) => {
      p3.errs = [];
      await closeCelebration(p3);
      try { await fn(); } catch (e) { fail(where, `couldn't finish: ${String(e.message).split('\n')[0]}`); return; }
      await p3.waitForTimeout(2500);
      for (const t of await redBoxes(p3)) fail(where, `error box: ${t}`);
      const text = await p3.locator('body').innerText();
      if (!expect.test(text)) fail(where, `didn't reach the result: ${text.slice(0, 300).replace(/\n+/g, ' | ')}`);
      for (const e of p3.errs) fail(where, e);
    };
    await round('Mission (Sara), typed', async () => {
      await p3.goto(BASE + '#/tool/sara'); await p3.waitForTimeout(900);
      await p3.getByRole('button', { name: /Start talking/ }).click(); await p3.waitForTimeout(2000);
      const box = p3.locator('textarea, input[type=text]').first();
      await box.fill('سلام، خوبم مرسی'); await p3.keyboard.press('Enter');
    }, /سلام، خوبم مرسی[\s\S]*سلام! خوبی/);
    // Weekly family mission (build 3): add a relative to the Family Map, rehearse with Sara, tick the goals.
    await round('Family Map', async () => {
      await p3.goto(BASE + '#/settings/family'); await p3.waitForTimeout(900);
      await p3.getByRole('button', { name: 'Add a relative' }).click();
      await p3.getByLabel('City').first().fill('Ilam');
      await p3.getByLabel('Fact 1').first().fill('retired teacher');
      await p3.getByLabel('City').first().blur();
    }, /Family Map[\s\S]*Remove/);
    await round('Mission rehearsal (Sara), typed', async () => {
      await p3.goto(BASE + '#/tool/sara/mission'); await p3.waitForTimeout(1200);
      if (!/MISSION · WEEK 1[\s\S]*Call your aunt[\s\S]*Hard run/i.test(await p3.locator('body').innerText())) throw new Error('no mission card on Sara');
      await p3.getByRole('link', { name: 'Rehearse' }).click(); await p3.waitForTimeout(2500);
      const box = p3.locator('textarea, input[type=text]').first();
      await box.fill('سلام خاله، می‌خوام بیام تهران'); await p3.keyboard.press('Enter'); await p3.waitForTimeout(1500);
      await p3.getByRole('button', { name: 'Finish' }).first().click(); await p3.waitForTimeout(4000);
      if (!/Your goals: \d of 5/.test(await p3.locator('body').innerText())) throw new Error(`no goal ticks after the rehearsal: ${(await p3.locator('body').innerText()).slice(-400).replace(/\n+/g, ' | ')}`);
      await p3.getByRole('button', { name: /and finish|Finish without cards/ }).click(); await p3.waitForTimeout(1500);
      await closeCelebration(p3);
    }, /Rehearsal done: \d of 5 goals/);
    await round('Fix ×3', async () => {
      await p3.goto(BASE + '#/tool/sara/fix'); await p3.waitForTimeout(900);
      for (let i = 0; i < 9; i++) { const b = p3.getByRole('button', { name: /^I said it/ }).first(); if (await b.isVisible().catch(() => false)) await b.click(); }
    }, /Fix ×3[\s\S]*Hard run next/);
    await round('Mission hard run opens', async () => {
      await p3.goto(BASE + '#/tool/sara/mission/hard'); await p3.waitForTimeout(2500);
    }, /Hard run: Call Grandma[\s\S]*Persian only; expect a surprise/);
    await round('Talk (Debrief retell), typed', async () => {
      await p3.goto(BASE + '#/tool/debrief'); await p3.waitForTimeout(900);
      await p3.getByRole('tab', { name: 'After a call' }).click();
      await p3.locator('textarea').first().fill('امروز با دوستم حرف زدیم درباره‌ی کار. I wanted to say I was tired.');
      await p3.getByRole('button', { name: /Debrief this/ }).click();
    }, /Errors per 100 words/);
    await round('Write (Daftar)', async () => {
      await p3.goto(BASE + '#/tool/daftar'); await p3.waitForTimeout(900);
      await p3.locator('textarea').first().fill('امروز رفتم سر کار. خیلی خسته بودم. شب با دوستم شام خوردیم.');
      await p3.getByRole('button', { name: /Check my Persian/ }).click();
    }, /Corrected/);
    await round('Listen (Graded Listening)', async () => {
      await p3.goto(BASE + '#/tool/listening'); await p3.waitForTimeout(900);
      await p3.getByRole('button', { name: /^Write it/ }).click();
    }, /(Persian voice|Listen with)[\s\S]*Did you get it\?/);
    // Monthly test with Sara as examiner (D-46): practise one writing and one speaking task, typed, double-marked.
    await round('Monthly test (Sara), writing practice', async () => {
      await p3.goto(BASE + '#/tool/exam'); await p3.waitForTimeout(900);
      if (!/The exam, with Sara as examiner/.test(await p3.locator('body').innerText())) throw new Error('no monthly test home');
      await p3.goto(BASE + '#/tool/exam/practice/w'); await p3.waitForTimeout(2500);
      await p3.getByLabel('Your answer').fill('سلام دخترخاله‌ی عزیزم، بهار میام تهران. چی برات بیارم؟');
      await p3.getByRole('button', { name: 'Done' }).click(); await p3.waitForTimeout(4000);
    }, /Writing[\s\S]*\d(\.\d)? \/ 5[\s\S]*Marked 2 times/);
    await round('Monthly test (Sara), speaking practice', async () => {
      await p3.goto(BASE + '#/tool/exam/practice/s2'); await p3.waitForTimeout(2500);
      await p3.getByRole('button', { name: /Start thinking time|Start/ }).first().click(); await p3.waitForTimeout(500);
      const now = p3.getByRole('button', { name: 'Start answering now' });
      if (await now.isVisible().catch(() => false)) await now.click();
      await p3.waitForTimeout(1500);
      const stop = p3.getByRole('button', { name: 'Stop' });
      if (await stop.isVisible().catch(() => false)) { await stop.click(); await p3.waitForTimeout(2500); }
      await p3.getByLabel('Your answer').fill('آشپزخونه‌مون کوچیکه ولی خیلی دوستش دارم.');
      await p3.getByRole('button', { name: /^(Done|Next task|Finish and mark)$/ }).click(); await p3.waitForTimeout(4000);
    }, /Describe a place[\s\S]*\/ 5[\s\S]*Marked 2 times/);
    // Verbs in sentences (B3): the first question is a whole sentence with a gap, never a verb alone.
    await round('Verbs in sentences', async () => {
      await p3.goto(BASE + '#/tool/verb-ladder/coach'); await p3.waitForTimeout(900);
      await p3.getByRole('button', { name: /^Start$/ }).click(); await p3.waitForTimeout(1500);
      const q = await p3.locator('main').innerText();
      if (!/___/.test(q)) throw new Error(`first question has no sentence with a gap: ${q.slice(0, 200).replace(/\n+/g, ' | ')}`);
      await p3.getByLabel('Your answer').fill('رسیدیم');
      await p3.getByRole('button', { name: 'Check' }).click(); await p3.waitForTimeout(2500);
    }, /Right|Almost|Not quite|Wrong/);
    // Stage test (B3, practice since D-49): the stage page opens a practice run of stage 1, with its own prompts.
    await round('Stage test', async () => {
      await p3.goto(BASE + '#/stage'); await p3.waitForTimeout(900);
      await p3.getByRole('button', { name: /Practise the stage 1 test/ }).click(); await p3.waitForTimeout(1500);
    }, /خودتو معرفی کن|Interview/);
    await p3.context().close();

    // 5. Start (build 4): one button on Today runs the day's rounds in order, each a real tool, chained by the
    //    Start bar ("Done, next"); then a Sunday session with this week's Majid episode linked on YouTube.
    const p5 = await newPage(browser);
    await p5.clock.setSystemTime(new Date('2026-12-14T09:00:00Z')); // day 1 of the plan: a 60-minute day (a missed day would make it 30)
    await seedClaudeKey(p5);
    try {
      // Start moved off Today to More (B3); the rounds page runs it the same way.
      await p5.goto(BASE + '#/start'); await p5.waitForTimeout(1200);
      await closeCelebration(p5);
      if (!/Today · 60 minutes/i.test(await p5.locator('body').innerText())) fail('Start', `no 60-minute day on the rounds page: ${(await p5.locator('main').innerText()).slice(0, 200).replace(/\n+/g, ' | ')}`);
      await p5.locator('main').getByRole('button', { name: /^Start$/ }).click();
      await p5.waitForTimeout(1500);
      const seen = [];
      for (let i = 0; i < 8; i++) {
        const url = p5.url();
        if (/\/phrases\/?$/.test(new URL(url).pathname)) { // the deck is its own page: come back and tick it on Start
          seen.push('deck');
          if (!(await p5.getByText(/Show answer|to review|phrases/i).first().isVisible().catch(() => false))) fail('Start: deck', 'the phrase deck did not open');
          await p5.goto(BASE + '#/start'); await p5.waitForTimeout(1200);
          await p5.getByRole('button', { name: /^Phrase deck: not done/ }).click(); await p5.waitForTimeout(800);
          continue;
        }
        await closeCelebration(p5);
        const hash = new URL(url).hash;
        if (hash.startsWith('#/start') || hash === '#/' || hash === '') { seen.push(hash || '(Today)'); break; }
        seen.push(hash);
        startRounds++;
        for (const t of await redBoxes(p5)) fail(`Start: ${hash}`, `error box: ${t}`);
        if (/Something went wrong|^Not found/m.test(await p5.locator('body').innerText())) fail(`Start: ${hash}`, 'error screen');
        const bar = p5.locator('.start-bar');
        if (!(await bar.isVisible().catch(() => false))) { fail(`Start: ${hash}`, 'no Start bar to chain to the next round'); break; }
        const actions = await p5.locator('main button:visible:not([disabled]), main a.btn:visible').count();
        if (!actions) fail(`Start: ${hash}`, 'nothing to press: a dead end');
        await bar.getByRole('button', { name: 'Done, next' }).click({ noWaitAfter: true });
        await p5.waitForTimeout(1800);
      }
      const want = ['#/tool/mirror/story', '#/tool/sara/', '#/tool/sara/fix', '#/tool/sara/', '#/tool/verb-ladder/coach', 'deck'];
      want.forEach((w, i) => { if (!(seen[i] ?? '').startsWith(w)) fail('Start', `round ${i + 1} opened ${seen[i]}, expected ${w}`); });
      await p5.goto(BASE + '#/start'); await p5.waitForTimeout(1200);
      if (!/All rounds done/.test(await p5.locator('body').innerText())) fail('Start', `the rounds page does not show the day as done: ${(await p5.locator('main').innerText().catch(() => '')).slice(0, 200).replace(/\n+/g, ' | ')}`);
      await p5.screenshot({ path: resolve(LAB, 'dist/e2e-start-done.png'), fullPage: true });
    } catch (e) { fail('Start', `couldn't finish: ${String(e.message).split('\n')[0]}`); }
    for (const e of p5.errs) fail('Start', e);
    await p5.context().close();

    const p6 = await newPage(browser);
    await p6.clock.setSystemTime(new Date('2026-12-20T09:00:00Z')); // Sunday of week 1
    try {
      await p6.goto(BASE + '#/start'); await p6.waitForTimeout(1200);
      const body = await p6.locator('body').innerText();
      if (!/Sunday session: 45 minutes[\s\S]*Talk with Sara[\s\S]*Retell it[\s\S]*Next week's mission/.test(body)) fail('Sunday', `not the Sunday session: ${body.slice(0, 300).replace(/\n+/g, ' | ')}`);
      if (/Majid/.test(body)) fail('Sunday', 'still mentions Majid');
      await p6.goto(BASE + '#/start/mission'); await p6.waitForTimeout(800);
      if (!/Next week's mission · week 2/i.test(await p6.locator('body').innerText())) fail('Sunday: next mission', 'no week 2 card');
    } catch (e) { fail('Sunday', `couldn't finish: ${String(e.message).split('\n')[0]}`); }
    for (const e of p6.errs) fail('Sunday', e);
    await p6.context().close();

    // 4. Phrase deck: tap it on Study and a card shows, with phrases already synced from another
    //    device. Then on a weak signal (every request hangs), it must still open from its cache.
    const ctx4 = await browser.newContext({ ...devices['iPhone 13'] }); // service workers on, like the real app
    await ctx4.addInitScript(() => {
      if (localStorage.getItem('p1000-progress')) return;
      const due = Date.now() - 36e5, last = due - 2 * 864e5, day = Math.floor(last / 864e5);
      const card = (s) => [1, day, 0, { d: 5, g: 4, l: 0, r: 3, s, t: 2, ls: 0, sd: 2, due, last }];
      localStorage.setItem('p1000-progress', JSON.stringify({ cards: { 'c-0002': card(2.3), 'c-0003': card(2.4) }, days: { [new Date(last).toISOString().slice(0, 10)]: 12 }, intro: { [day]: 2 } }));
    });
    const p4 = await ctx4.newPage();
    p4.errs = [];
    p4.on('pageerror', (e) => p4.errs.push(`pageerror: ${e.message}`));
    const openDeck = async (where, ms) => {
      await p4.goto(BASE + '#/');
      await p4.waitForTimeout(1000);
      const t0 = Date.now();
      try {
        await p4.locator('a[href="phrases/"]').first().click({ noWaitAfter: true });
        await p4.getByText('Show answer').waitFor({ timeout: ms });
      } catch {
        fail(where, `no card after ${ms / 1000} s: ${(await p4.locator('body').innerText().catch(() => '')).slice(0, 200).replace(/\n+/g, ' | ')}`);
        return;
      }
      if (!/to review/.test(await p4.locator('body').innerText())) fail(where, 'deck shows no review count');
      console.log(`  ${where}: card after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    };
    await openDeck('Phrase deck', 15000);
    await p4.waitForTimeout(2000); // let its service worker finish caching
    await ctx4.route('**/*', async (r) => { await new Promise((x) => setTimeout(x, 30000)); r.continue().catch(() => {}); });
    await openDeck('Phrase deck, weak signal', 12000);
    for (const e of p4.errs) fail('Phrase deck', e);
    await ctx4.close();
  } finally {
    await browser.close();
    try { process.kill(-server.pid); } catch { server.kill(); } // the whole group, so no preview is left behind
  }
  console.log(`fresh phone: ${rounds} Today rounds opened with no keys; 2 full Daily Three story ladders and a retell; Sara, Debrief, Daftar and Listening done with a Claude key only; Phrase deck opened online and on a weak signal; Start ran ${startRounds} rounds in order plus the deck, and the Sunday session (no Majid); ${failures.length} failing`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(failures.length ? 1 : 0);
})();
