# Promptimizer

Promptimizer helps developers and AI users turn rough prompts into structured, model-tailored instruction sets for Claude, GPT, Gemini, or local models — with chain-of-thought, few-shot, and XML technique toggles, iterative refinement, a word-diff view, and a side-by-side before/after test bench.

Live website: [https://promptimizer.optiqo.dev/](https://promptimizer.optiqo.dev/) · [📋 Public Roadmap](https://github.com/users/OptiLabResearch/projects/1/views/1) · [MIT License](LICENSE)

![Promptimizer interface showing structured prompt optimization with model controls and diff view](public/og-image.png)

Runs entirely on Cloudflare Pages + Pages Functions. No database, no build step — a static HTML page plus small API functions that call whatever OpenAI-compatible, Anthropic-compatible, or Google-compatible endpoint you configure.

---

## 🔍 How It Works

Promptimizer takes a user's rough prompt and applies advanced prompt engineering principles to rewrite it into a highly structured, model-tailored version. Under the hood, it performs the following steps:

1. **Meta-Prompting:** Uses optimized system instructions to guide an LLM to critique and restructure your prompt.
2. **Technique Toggles:** Users can toggle advanced prompting techniques such as:
   - **Chain of Thought (CoT):** Guides the model to reason step-by-step before outputting the final response.
   - **Few-Shot Examples:** Inserts dynamic/static placeholder examples to teach the model style/format.
   - **XML Formatting:** Structures inputs and outputs with XML tags for optimal readability by modern LLMs.
3. **Model-Specific Guidance:** Tailors the optimized prompt structure depending on the target model selected (e.g., Claude, GPT, Gemini, or Local).
4. **Iterative Refinement:** Allows users to refine prompts iteratively, analyzing the differences in a clean word-diff view.
5. **Comparison Test Bench:** Runs a before/after comparison test against both the raw prompt and the optimized prompt in parallel using live completion APIs.

---

## 🛠️ Getting Started & Hosting Locally

### Prerequisites
- **Node.js** (v18 or higher recommended)
- A Cloudflare account (if deploying to Cloudflare Pages)

### Local Setup
1. **Clone this repository:**
   ```bash
   git clone https://github.com/OptiLabResearch/promptimizer.git
   cd promptimizer
   ```
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Configure Environment Variables:**
   Copy the example environment variable file to `.dev.vars` and add any provider API keys you wish to use during development:
   ```bash
   cp .dev.vars.example .dev.vars
   ```
   *Note: `.dev.vars` is ignored by Git and will never be committed.*

4. **Start the local development server:**
   ```bash
   npm run dev
   ```
   This will start `wrangler pages dev`, serving the frontend and API routes on [http://localhost:8788](http://localhost:8788).

### Bring Your Own API Key (Default)
By default, anyone using your hosted instance can click the settings gear in the top-right corner to configure their own LLM provider (Groq, Google, OpenRouter, NVIDIA NIM, OpenAI, Anthropic, or any custom OpenAI-compatible endpoint) and API key. These keys are stored only in the user's browser (`localStorage`) and sent directly to the serverless function per request — they are never logged or stored server-side.

---

## 🌐 Deploying to Cloudflare Pages

You can deploy the project to Cloudflare Pages in one of two ways:

1. **GitHub Git-Integration (Recommended):** Connect this repository directly in the Cloudflare Pages dashboard for automatic deployment on every git push.
2. **Manual CLI Deployment:**
   ```bash
   npm run deploy
   ```

---

## ⚙️ Optional: Hosting a Shared Free-Tier Key

If you want visitors to be able to use the tool without entering their own key, you can configure shared API keys as environment variables/secrets on the Pages project in the Cloudflare Dashboard (Settings → Environment Variables / Secrets):

* **`HOSTED_PROVIDER`**: Comma-separated list of providers, tried in order (e.g., `groq,google,nvidia,openrouter`). If every model on one provider errors out (e.g., rate-limited), the next provider in the list is automatically tried as a fallback.
* **`HOSTED_MODEL_<PROVIDER>`**: Comma-separated list of model IDs scoped to that specific provider (e.g. `HOSTED_MODEL_GROQ="openai/gpt-oss-120b"`).
* **Secrets (`GROQ_API_KEY`, `GOOGLE_API_KEY`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`)**: Configure these as encrypted **secrets** in the Cloudflare Pages settings. Never expose keys in plain environment variables or commit them to the repository.

---

## 📂 Project Layout

```
public/index.html                           The single-page frontend application (vanilla HTML/CSS/JS)
public/vendor/                              Vendored web-themes v1.1.1 assets and notices
functions/api/optimize-prompt.js            POST — one-shot optimize/refine/critique endpoint
functions/api/optimize-prompt/stream.js     POST — SSE streamed optimize endpoint
functions/api/optimize-prompt/test.js       POST — test run comparison endpoint
functions/api/transcribe.js                 POST — Groq Whisper audio transcription fallback
functions/api/event.js                      POST — anonymous Analytics Engine event ingestion
functions/api/stats.js                      GET — token-gated analytics dashboard (STATS_TOKEN)
functions/_lib/optimizer.js                 Shared prompt-building & LLM provider execution logic
docs/                                       User manual, methodology, model guide, FAQ/security, privacy policy, and DESIGN.md
tests/unit.js                               Unit tests (run via `npm test`)
tests/functional.spec.ts                    Playwright browser tests (run via `npx playwright test`)
```

---

## 🤝 Contributing

We welcome contributions to Promptimizer! Here are some ways you can help:
- **Optimize Templates:** Improve the prompt optimization templates located in `functions/_lib/optimizer.js`.
- **Add Model Guidelines:** Update target model-specific rules to match the latest best practices.
- **UI/UX Enhancements:** Suggest and implement improvements to the frontend user interface in `public/index.html`.
- **Bug Fixes:** Submit pull requests for issues found in either the frontend or backend Pages Functions.

### Run Tests
Ensure all unit tests pass before submitting a PR:
```bash
npm test
```
For browser end-to-end checks after installing dependencies (`npm install`):
```bash
npx playwright test
```

Use the [bug report](.github/ISSUE_TEMPLATE/bug_report.md), [feature request](.github/ISSUE_TEMPLATE/feature_request.md), and [PR](.github/PULL_REQUEST_TEMPLATE.md) templates when opening issues or pull requests.

---

## 📚 Documentation

- [App Manual](docs/app_manual.md) — controls, views, and keyboard/voice workflows
- [Methodology](docs/methodology.md) — how Promptimizer structures and critiques prompts
- [Recommended Models](docs/recommended_models.md) — choosing a model and provider
- [Why It Exists](docs/why_it_exists.md) — design goals and audience
- [FAQ & Security](docs/faq_security.md) — BYOK storage, proxying, and threat model
- [Privacy Policy](docs/privacy_policy.md) — client-side storage, proxying, and Turnstile disclosure
- [Design Brief](docs/DESIGN.md) — `web-themes` appearance and token notes

---

## 🩺 Troubleshooting

- **Hosted mode returns a missing-key error locally:** Copy `.dev.vars.example` to `.dev.vars` and add at least one provider key, or supply your own API key in the in-page Settings panel.
- **`/api/stats` returns HTTP `401`:** `/api/stats` fails closed when `STATS_TOKEN` is unset. Set `STATS_TOKEN` (plus `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`) in your environment or Cloudflare Pages secrets.
- **Voice dictation falls back or times out:** `/api/transcribe` requires `GROQ_API_KEY` and accepts clips up to 5 MB.

---

## 📄 License

Licensed under the [MIT License](LICENSE).
