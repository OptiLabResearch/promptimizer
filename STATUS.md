# Promptimizer Engine v2

## State
- Local working tree on master. No deployment, commit or push.
- Adaptive rewriting, agent and persistent-instruction profiles, optional health feedback, constrained review and refinement.
- Provider-aware schemas, validated responses, single-model Test Bench with ties and truncation notices.
- Added 100 synthetic cases, v1 fixture, local Ollama experiments and isolated browser coverage.

## In Progress
- Implementation complete. One local translation comparison with qwen2.5:3b-instruct tied on the final run. This is a smoke test only.

## Next Action
- Run a broader evaluation before claiming quality gains. Review human judgments alongside model scores.
- Verify installed providers with real credentials before release.

## Key Files
- functions/_lib/engine.js, functions/_lib/optimizer.js, functions/api/optimize-prompt*
- public/index.html, docs/methodology.md, tests/evals/, tests/engine.spec.ts

## Blockers
- None for local implementation. Hosted integrations and the full live corpus remain unverified.
