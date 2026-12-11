/** Model routing (docs/core/claude.md, Routes). Tools pick a route, never a model ID. */
export const ROUTES = {
    correct: { model: 'claude-opus-5-5', effort: 'high', maxTokens: 16_000, fallbacks: true },
    generate: { model: 'claude-opus-5-5', effort: 'medium', maxTokens: 16_000, fallbacks: true },
    converse: { model: 'claude-opus-5-5', effort: 'low', maxTokens: 600, fallbacks: true },
    extract: { model: 'claude-haiku-5-5', effort: 'low', maxTokens: 8_000, fallbacks: false },
    gloss: { model: 'claude-haiku-5-5', effort: 'low', maxTokens: 1_000, fallbacks: false },
    /** Verb Coach: one short turn per answer, so fast and cheap matters most; the engine checks the forms (D-32). */
    coach: { model: 'claude-haiku-5-5', effort: 'low', maxTokens: 1_500, fallbacks: false },
};
/** US$ per million tokens. Verify on the pricing page when changing models (decisions.md, D-06). */
export const PRICES = {
    'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite1h: 8 },
    'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite1h: 0.2 },
};
export function costUsd(model, u) {
    const p = PRICES[model] ?? PRICES['claude-opus-5-5'];
    const m = 1_000_000;
    return ((u.input_tokens * p.input + u.output_tokens * p.output + (u.cache_read_input_tokens ?? 0) * p.cacheRead + (u.cache_creation_input_tokens ?? 0) * p.cacheWrite1h) / m);
}
/** Rough pre-call estimate for the cost badge: ~4 characters per token for mixed Persian/English. */
export function estimateUsd(route, inputChars, expectedOutputTokens) {
    const r = ROUTES[route];
    return costUsd(r.model, { input_tokens: Math.ceil(inputChars / 3), output_tokens: expectedOutputTokens * 3 });
}
