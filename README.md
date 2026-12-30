# Promptimizer

Promptimizer Engine v2 edits prompts for chat, coding, research and AI agents. It can keep clear requests unchanged, flag missing context and compare results side by side.

[Open Promptimizer](https://promptimizer.optiqo.dev/) · [App Manual](docs/app_manual.md) · [Public Roadmap](https://github.com/users/OptiLabResearch/projects/1/views/1) · [MIT License](LICENSE)

![Promptimizer interface showing structured prompt optimization with model controls and diff view](public/og-image.png)

The app runs on Cloudflare Pages with a static frontend and Pages Functions that call the configured AI provider. Getting a result requires an available shared model or your own API key. Model availability and usage limits depend on the provider.

---

## 🔍 How It Works

The optimizer infers the task and chooses an appropriate level of structure. Select an intended use, target model and optional techniques to guide the rewrite. Deep reviews the draft with the same preferences. Refine applies a targeted change. Prompt Health and questions stay outside the copyable text.

Test Bench runs both prompts on one model and records your preference locally. See [the methodology](docs/methodology.md) for limitations and repeatable local experiments.

To try it, paste `Draft a polite email declining a meeting and ask for notes.` and select **Optimize**. Expect a copyable prompt for drafting the email. The editor may keep the original wording if it already fits the task.

---

## 🛠️ Getting Started & Hosting Locally

### Prerequisites
- **Node.js** 22.19 or later
- A Cloudflare account (if deploying to Cloudflare Pages)

### Local Setup
1. **Clone this repository:**
   ```bash
   git clone https://github.com/OptiLabResearch/promptimizer.git
   cd promptimizer
   ```
2. **Install dependencies:**
   ```bash
   npm ci
   ```
3. **Configure Environment Variables:**
   Copy the example environment variable file to `.dev.vars` and add any provider API keys you wish to use during development:
   ```bash
   cp .dev.vars.example .dev.vars
   ```
   Git ignores `.dev.vars` and environment-specific variants. Keep real keys out of both example files.

4. **Start the local development server:**
   ```bash
   npm run dev
   ```
   This will start `wrangler pages dev`, serving the frontend and API routes on [http://localhost:8788](http://localhost:8788).

### Shared Access and Bring Your Own API Key
In **API settings**, select **Use shared hosted key (if available)** or choose a provider and enter your key. For **Custom (OpenAI-compatible)**, also enter the base URL and model ID. The app saves your key in browser `localStorage` and sends it with each model request to a Pages Function, which forwards it to the configured provider. See [FAQ & Security](docs/faq_security.md) for the request path and [Recommended Models](docs/recommended_models.md) for how to choose a model.

---

Custom OpenAI-compatible endpoints require the site operator to configure a comma-separated list of exact HTTPS base URLs in `CUSTOM_PROVIDER_BASE_URLS`. Add it to `.dev.vars` locally or the Pages Functions configuration for a deployment. Only add endpoints you control or trust. Built-in provider URLs and the Cloudflare Workers AI OpenAI-compatible endpoint are supported directly.

## 🌐 Deploying to Cloudflare Pages

For a Git-connected Pages project, set the build output directory to `public` and leave the build command empty. Cloudflare picks up Pages Functions from the root `functions/` directory.

For a CLI deployment, authenticate Wrangler for the target account and set the Pages project and branch explicitly:

```bash
npm run deploy -- --project-name=your-pages-project --branch=your-production-branch
```

Use the production branch shown in your Pages project settings to deploy to its production domains. The repository's [Wrangler configuration](wrangler.toml) sets provider defaults and declares the Analytics Engine binding. Roll back a production release from Workers & Pages → Promptimizer → Deployments by selecting the previous successful production deployment.

---

## ⚙️ Optional: Hosting a Shared Free-Tier Key

If you want visitors to be able to use the tool without entering their own key, you can configure shared API keys as environment variables/secrets on the Pages project in the Cloudflare Dashboard (Settings → Environment Variables / Secrets):

* **`HOSTED_PROVIDER`**: Comma-separated list of providers, tried in order (e.g., `groq,google,nvidia,openrouter`). If every model on one provider errors out (e.g., rate-limited), the next provider in the list is automatically tried as a fallback.
* **`HOSTED_MODEL_<PROVIDER>`**: Comma-separated list of model IDs scoped to that provider (e.g. `HOSTED_MODEL_GROQ="openai/gpt-oss-120b"`). `HOSTED_MODEL` is the fallback list for the first provider if its scoped setting is absent.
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
functions/api/event.js                      POST — Analytics Engine usage event ingestion
functions/api/stats.js                      GET/POST — token-gated analytics dashboard (STATS_TOKEN)
functions/_lib/optimizer.js                 Provider capabilities, routing and completion handling
functions/_lib/engine.js                    Editing policy, output validation and review decisions
tests/evals/                                Evaluation cases, v1 baseline and local experiment runner
docs/                                       User manual, methodology, model guide, FAQ/security, privacy policy, and DESIGN.md
tests/unit.js                               Unit tests (run via `npm test`)
tests/engine.spec.ts                        Isolated browser flows with mocked APIs
tests/functional.spec.ts                    Browser checks against the production site
```

---

## 🤝 Contributing

We welcome contributions to Promptimizer! Here are some ways you can help:
- **Improve editing guidance:** Update the policy and task profiles in `functions/_lib/engine.js`.
- **Update provider support:** Maintain model capabilities and request formats in `functions/_lib/optimizer.js`.
- **UI/UX Enhancements:** Suggest and implement improvements to the frontend user interface in `public/index.html`.
- **Bug Fixes:** Submit pull requests for issues found in either the frontend or backend Pages Functions.

### Run Tests

```bash
npm test
npm run eval
npx playwright install chromium
npx playwright test tests/engine.spec.ts
```

Run the production browser suite separately when verifying a deployment:

```bash
npx playwright test tests/functional.spec.ts
```

Use the [bug report](.github/ISSUE_TEMPLATE/bug_report.md), [feature request](.github/ISSUE_TEMPLATE/feature_request.md), and [PR](.github/PULL_REQUEST_TEMPLATE.md) templates when opening issues or pull requests.

---

## 📚 Documentation

- [App Manual](docs/app_manual.md) — controls, views, and keyboard shortcuts
- [Methodology](docs/methodology.md) — how Promptimizer structures and critiques prompts
- [Recommended Models](docs/recommended_models.md) — choosing a model and provider
- [Why It Exists](docs/why_it_exists.md) — design goals and audience
- [FAQ & Security](docs/faq_security.md) — BYOK storage, proxying, and threat model
- [Privacy Policy](docs/privacy_policy.md) — browser storage, provider requests, analytics, and feedback
- [Design Brief](docs/DESIGN.md) — `web-themes` appearance and token notes

---

## 🩺 Troubleshooting

- **Hosted mode returns a missing-key error locally:** Copy `.dev.vars.example` to `.dev.vars` and add at least one provider key, or supply your own API key in the in-page Settings panel.
- **`/api/stats` returns HTTP `401`:** Configure `STATS_TOKEN` in the Functions environment and submit it in the dashboard form or send it in the `X-Stats-Token` header. The dashboard also needs `CLOUDFLARE_ACCOUNT_ID` and a `CLOUDFLARE_API_TOKEN` with Account Analytics Read permission.
- **Voice dictation falls back or times out:** `/api/transcribe` requires `GROQ_API_KEY` and accepts clips up to 5 MiB.

---

## 📄 License

Licensed under the [MIT License](LICENSE).
