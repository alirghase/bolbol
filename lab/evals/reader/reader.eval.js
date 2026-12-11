import { beforeAll, expect, it } from 'vitest';
import { db } from '../../src/core/db';
import { key } from '../../src/core/fa';
import { loadClassifier } from '../../src/core/read';
import { generateStory, targetCounts } from '../../src/tools/reader/logic';
import { evalSettings, freshDb, hasArabicLetters, report, serveStatic, spent } from '../harness';
import { FIXTURES } from './fixtures';
/**
 * evals/reader: Graded Reader generation (docs/tools/09-graded-reader.md, acceptance 1–3).
 * A generation passes when it meets 95% spoken / 92% written coverage after at most 2 rewrites,
 * both versions have the same paragraphs, every target appears at least twice, there are
 * 3 questions, and no Arabic ي/ك. Acceptance 1 needs ≥ 90% to pass.
 */
beforeAll(() => { serveStatic(); });
it('generates stories the learner can read', async () => {
    const settings = evalSettings();
    const results = [];
    let cost = 0;
    let model = '?';
    const revisions = [];
    for (const f of FIXTURES) {
        await freshDb();
        const t0 = Date.now() - 60_000;
        await db.lexicon.bulkPut(f.targets.map((form, i) => ({ key: key(form), form, status: 'seen', firstSeen: t0 + i, produceCount: 0, cardIds: [] })));
        const c = await loadClassifier();
        const notes = [];
        try {
            const g = await generateStory(f.req, c, settings);
            revisions.push(g.revisions);
            const paras = g.content.paragraphs ?? [];
            if (g.warning)
                notes.push(`coverage ${Math.round(g.coverage.spoken * 100)}% / ${Math.round(g.coverage.formal * 100)}% after ${g.revisions} rewrites (${g.coverage.unknown.slice(0, 8).join('، ')})`);
            if (!paras.length || paras.some((p) => !p.spoken.trim() || !p.formal.trim()))
                notes.push('a paragraph is missing one version');
            const counts = targetCounts(paras, f.targets);
            const thin = f.targets.filter((t) => (counts[t] ?? 0) < 2);
            if (thin.length)
                notes.push(`targets used < 2 times: ${thin.map((t) => `${t} (${counts[t] ?? 0})`).join('، ')}`);
            if ((g.content.questions ?? []).length !== 3)
                notes.push(`${(g.content.questions ?? []).length} questions`);
            if (hasArabicLetters(JSON.stringify(paras)))
                notes.push('Arabic ي/ك');
            notes.length || console.log(`✓ ${f.id}: ${g.content.title} · ${Math.round(g.coverage.spoken * 100)}% / ${Math.round(g.coverage.formal * 100)}% · ${g.revisions} rewrites`);
        }
        catch (e) {
            notes.push(`error: ${e.message}`);
        }
        cost += await spent('reader');
        model = (await db.apiLog.orderBy('at').last())?.model ?? model;
        results.push({ id: f.id, pass: !notes.length, notes });
    }
    const avgRev = revisions.length ? (revisions.reduce((a, b) => a + b, 0) / revisions.length).toFixed(1) : '–';
    const rate = report('reader', results, cost, model, [`${FIXTURES.length} requests · average rewrites ${avgRev} · acceptance 1 needs ≥ 90%`]);
    expect(rate).toBeGreaterThanOrEqual(0.9);
});
