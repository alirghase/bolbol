/**
 * End-to-end smoke test (Playwright, Chromium): opens every screen and every built tool at
 * 390×844 in light and dark, in week 1 of the plan, and fails on a page error, a console error,
 * an empty screen or a horizontal scrollbar. No API key, so AI tools must show their key gate
 * instead of breaking. Run after `pnpm build`:  pnpm e2e
 * Uses the Playwright that ships with the environment (no project dependency, D-36).
 */
const { chromium } = require('playwright');
const { readFileSync, cpSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { spawn } = require('node:child_process');

const LAB = resolve(__dirname, '..');
const PORT = 4321;
const BASE = `http://localhost:${PORT}/`;

const registry = readFileSync(resolve(LAB, 'src/tools/registry.ts'), 'utf8');
const ready = [...registry.matchAll(/slug: '([a-z0-9-]+)'[^\n]*status: 'ready'/g)].map((m) => m[1]).filter((s) => s !== 'phrases');
const routes = ['#/', '#/practice', '#/stage', '#/me', '#/plan', '#/settings', '#/milestones', ...ready.map((s) => `#/tool/${s}`), 'phrases/'];

// Serve Persian 1000's data beside the build, as the Pages deploy does.
mkdirSync(resolve(LAB, 'dist/phrases'), { recursive: true });
for (const f of ['index.html', 'base.json', 'core.json', 'glossary.json', 'weeks', 'sw.js', 'manifest.json'])
  try { cpSync(resolve(LAB, '..', f), resolve(LAB, 'dist/phrases', f), { recursive: true }); } catch { /* optional file */ }

(async () => {
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: LAB, stdio: 'ignore', detached: true });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(BASE)).ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  const browser = await chromium.launch();
  const failures = [];
  let checked = 0;
  try {
    for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      await page.clock.install({ time: new Date('2026-12-16T09:00:00Z') });
      let errs = [];
      page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(`console: ${m.text().slice(0, 200)}`); });
      for (const r of routes) {
        errs = [];
        await page.goto(BASE + r);
        await page.waitForTimeout(900);
        const body = (await page.locator('body').innerText()).trim();
        const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        if (body.length < 40) errs.push('screen is empty');
        if (/Not found/.test(await page.title()) || /^Not found/m.test(body)) errs.push('route not found');
        if (wide) errs.push('scrolls sideways at 390 px');
        if (errs.length) failures.push(`${scheme} ${r}: ${errs.join(' | ')}`);
        checked++;
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    try { process.kill(-server.pid); } catch { server.kill(); }
  }
  console.log(`e2e smoke: ${checked} screens checked (${routes.length} routes × light/dark), ${failures.length} failing`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(failures.length ? 1 : 0);
})();
