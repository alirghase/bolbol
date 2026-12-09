# Prompt evals

Real API calls on synthetic fixtures, checked by properties rather than exact text (docs/core/claude.md → Evals). They cost credit (the Evals envelope is US$10/month), so the learner approves each run.

```bash
cd lab
ANTHROPIC_API_KEY=sk-ant-… pnpm eval register   # Register Switcher polish, about US$0.50
ANTHROPIC_API_KEY=sk-ant-… pnpm eval reader     # Graded Reader generation, about US$1–2
```

Each run prints the pass rate and cost and appends a section to `evals/<tool>/RESULTS.md`. `harness.ts` serves the app's static data (Persian 1000, the glossary, graded stories) from the repo and sends only Claude calls to the network.
