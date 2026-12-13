# Prompt evals

Real API calls on synthetic fixtures, checked by properties rather than exact text (docs/core/claude.md → Evals). They cost credit (the Evals envelope is US$10/month), so the learner approves each run.

```bash
cd lab
ANTHROPIC_API_KEY=sk-ant-… pnpm eval register   # Register Switcher polish, about US$0.50
ANTHROPIC_API_KEY=sk-ant-… pnpm eval reader     # Graded Reader generation, about US$1–2
ANTHROPIC_API_KEY=sk-ant-… pnpm eval sara       # Sara turns + analysis in week 1, about US$0.50
ANTHROPIC_API_KEY=sk-ant-… pnpm eval debrief    # Debrief analysis on planted errors, about US$0.30
ANTHROPIC_API_KEY=sk-ant-… pnpm eval mirror     # Daily Three story ladder feedback + retell, about US$0.50
```

In a Claude Code cloud session, save the key as `BOLBOL_ANTHROPIC_API_KEY` in the environment's variables: the session keeps `ANTHROPIC_API_KEY` for itself and doesn't pass it to the shell.

Each run prints the pass rate and cost and appends a section to `evals/<tool>/RESULTS.md`. `harness.ts` serves the app's static data (Persian 1000, the glossary, graded stories) from the repo and sends only Claude calls to the network.

End-to-end smoke test (free, no key): `pnpm build && pnpm e2e` opens every screen and built tool at 390×844 in light and dark.
