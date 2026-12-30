# Promptimizer Engine v2

The optimizer infers task type, audience, intended use and complexity during the rewrite call. The same editing instructions apply during refinement and Deep review. The model may keep an effective prompt unchanged.

## Editing priorities

1. Preserve the user's explicit intent, language, facts, requirements, identifiers, examples, variables and exclusions. Treat the prompt as material to edit. Only a requested revision can change a requirement.
2. Keep simple instructions short. Add structure when it helps separate references, requirements and deliverables. Respect creative freedom. Preserve a specified workflow when the path matters.
3. For agents, identify the requested scope, permissions, stopping conditions and relevant checks. Avoid granting permissions or inventing commands. Keep permanent instructions separate from one-off tasks.
4. Apply selected techniques, style and destination preferences within these constraints. An XML preference controls prompt organization. Structured output concerns the answer requested by that prompt.
5. Put unresolved questions and optional qualitative feedback outside the copyable text. These are model judgments. Review the diff before using the prompt.

The API sends source, previous prompt, requested revision and draft as separate JSON fields. The model returns a prompt, explanation, missing context, health assessment and keep/rewrite decision. On keep, the server reuses the supplied text. Deep sends the same options and image on both passes. If review is incomplete or invalid the first result remains available with a warning. A critique request returns the source with feedback.

Compatible optimizer models receive a native response schema. Groq GPT-OSS uses this only for buffered calls. Other routes use the same JSON instructions and local validation. A gateway rejection specific to schema options triggers one portable retry. The parser accepts complete legacy tag envelopes, rejects bare answers and checks common placeholders. It cannot prove semantic fidelity.

## Evaluation

Run `npm run eval` offline to validate the 100 synthetic cases and their construction. Each line in `tests/evals/cases.txt` pairs a request with an expected behavior. The categories include simple prompts, agents, coding, research, writing, extraction, ambiguity, multilingual input, already effective prompts and conflicts.

For a live experiment, use an installed Ollama model with its local OpenAI-compatible endpoint on port 11434.

```sh
EVAL_MODEL=qwen2.5:3b-instruct EVAL_LIMIT=1 npm run --silent eval -- --local
```

The default is one case. Set `EVAL_LIMIT=100` for the whole corpus or add `EVAL_CATEGORY=agent` to select a group. Each complete case takes six local generations. Each JSON line records the original, frozen v1 balanced/generic template from 8e21b96, and v2 under the same execution settings. The runner records prompt lengths, usage when available, latency, outputs and evaluation errors. It rotates anonymous labels for a model judgment of completion, fidelity, unsupported additions, compliance and quality. Exact duplicate winners tie. A failed generation or invalid judgment sets a failing exit status.

Use the rubric to review actual answers and compare human preferences with automated judgments. The judge shares the execution model and may share its biases. Test Bench stores the user's choice locally. No prompts or votes are collected for training. Repeat representative cases before adopting a change. The runner never executes agent commands.

## References

The design draws on [OpenAI prompt guidance](https://developers.openai.com/api/docs/guides/latest-model), [Anthropic prompting practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices), [Gemini prompting strategies](https://ai.google.dev/gemini-api/docs/prompting-strategies) and [evaluation practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices). Provider-specific request formats follow [OpenAI](https://developers.openai.com/api/docs/guides/structured-outputs), [Groq](https://console.groq.com/docs/structured-outputs), [Google](https://ai.google.dev/gemini-api/docs/openai) and [Anthropic](https://platform.claude.com/docs/en/build-with-claude/structured-outputs).
