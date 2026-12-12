/**
 * "Fresh phone, no keys" end-to-end test (Playwright, Chromium, 390×844).
 *
 * Bolbol must never dead-end. From a clean install it:
 *   1. opens every round on Today and fails on a page error, a red error box, or a screen with
 *      nothing to press (each round must offer a real action or a one-tap key setup);
 *   2. does a whole Daily Three with NO keys at all: speak (fake microphone), stop, type what you
 *      said when the browser heard nothing, and get your words a minute;
 *   3. does a whole Daily Three with only a Claude key (no transcription key), with Claude mocked,
 *      through to the 3 fixes and saving.
 * Run after `pnpm build`:  pnpm e2e:fresh
 * Uses the Playwright that ships with the environment, or NODE_PATH in CI (no project dependency, D-36).
 */
const { chromium } = require('playwright');
const { cpSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { spawn } = require('node:child_process');

const LAB = resolve(__dirname, '..');
const PORT = 4323;
const BASE = `http://localhost:${PORT}/`;
mkdirSync(resolve(LAB, 'dist/phrases'), { recursive: true });
for (const f of ['index.html', 'base.json', 'core.json', 'glossary.json', 'weeks', 'sw.js', 'manifest.json'])
  try { cpSync(resolve(LAB, '..', f), resolve(LAB, 'dist/phrases', f), { recursive: true }); } catch { /* optional file */ }

const OUT = {
  fixes: [1, 2, 3].map((n) => ({ what: `fix ${n}`, why: 'because', examples: [{ said: 'من رفتم بازار', better: 'رفتم بازار' }] })),
  errors: [{ type: 'verb.ending', wrong: 'رفتیم', right: 'رفتم', context: 'رفتم بازار', explanation: 'x', severity: 2, selfCorrected: false }],
  rewrite: 'دیروز رفتم بازار، یه کم میوه خریدم.',
  cards: [{ fa: 'یه کم میوه خریدم', en: 'I bought a bit of fruit', tr: 'ye kam mive kharidam', kind: 'phrase', words: ['میوه'], why: 'pause' }],
  praise: 'Good.',
};

const failures = [];
const fail = (where, what) => failures.push(`${where}: ${what}`);

async function newPage(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', permissions: ['microphone'] });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date('2026-12-16T09:00:00Z') });
  page.errs = [];
  page.on('pageerror', (e) => page.errs.push(`pageerror: ${e.message}`));
  // Every network call to a paid API with no key would be a bug; with a key, Claude is mocked.
  await page.route(/api\.anthropic\.com/, (r) => r.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text: JSON.stringify(OUT) }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }),
  }));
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

/** Speak for 3 s, stop, then get past "what did you say?" if the browser heard nothing. Returns the final screen text. */
async function dailyThree(page, where) {
  await page.goto(BASE + '#/');
  await page.waitForTimeout(900);
  const href = await page.locator('a[href="#/tool/mirror/free"]').first().getAttribute('href').catch(() => null);
  if (href !== '#/tool/mirror/free') fail(where, 'Today has no Daily Three link that opens free talk');
  await page.goto(BASE + '#/tool/mirror/free');
  await page.waitForTimeout(700);
  for (const t of await redBoxes(page)) fail(where, `start screen shows an error: ${t}`);
  await page.getByRole('button', { name: /^Start/ }).click(); // makes the session
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /^Start$/ }).click(); // the round itself
  await page.waitForTimeout(3000);
  for (const t of await redBoxes(page)) fail(where, `while recording: ${t}`);
  const stopBtn = page.getByRole('button', { name: /^Done$|Stop early/ });
  if (!(await stopBtn.isVisible().catch(() => false))) {
    fail(where, `recording never started: ${(await page.locator('main, body').first().innerText()).slice(0, 300).replace(/\n+/g, ' | ')}`);
    return '';
  }
  await stopBtn.click();
  await page.waitForTimeout(2500);
  if (await page.getByText('What did you say?').isVisible()) {
    await page.locator('textarea').first().fill('دیروز رفتم بازار و یه کم میوه خریدم');
    await page.getByRole('button', { name: 'Measure it' }).click();
    await page.waitForTimeout(2500);
  }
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
  try {
    // 1. Every round on Today, no keys.
    const page = await newPage(browser);
    await page.goto(BASE + '#/');
    await page.waitForTimeout(1200);
    const links = [...new Set(await page.locator('a.open').evaluateAll((as) => as.map((a) => a.getAttribute('href'))))];
    if (links.length < 5) fail('Today', `only ${links.length} rounds found`);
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
    if (!/fix 1/.test(body)) fail('Daily Three, Claude key only', `never showed the 3 fixes: ${body.slice(0, 400).replace(/\n+/g, ' | ')}`);
    for (const e of p3.errs) fail('Daily Three, Claude key only', e);
    await p3.screenshot({ path: resolve(LAB, 'dist/e2e-daily-three.png'), fullPage: true });
    await p3.context().close();
  } finally {
    await browser.close();
    try { process.kill(-server.pid); } catch { server.kill(); } // the whole group, so no preview is left behind
  }
  console.log(`fresh phone: ${rounds} Today rounds + 2 full Daily Threes, ${failures.length} failing`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(failures.length ? 1 : 0);
})();
