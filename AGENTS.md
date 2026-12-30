# Promptimizer — Project Guidelines

This is a Cloudflare Pages project. Run local commands from the repository
root. See [docs/DESIGN.md](docs/DESIGN.md) for the `web-themes` appearance and
token design brief.

## Credentials and Environment

Cloudflare Wrangler's local secrets file is the repo-root `.dev.vars`; it is
ignored by git along with environment-specific variants. Use environment
variables and never open, print, copy, or commit
the credential file.

The project uses:

- `GROQ_API_KEY`
- `GOOGLE_API_KEY`
- `NVIDIA_API_KEY`
- `OPENROUTER_API_KEY`
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `STATS_TOKEN`

For local Pages Functions development, use `npm run dev`; Wrangler reads
`.dev.vars`. If a command reports a missing credential, report only the
missing variable name. Hermes also manages the shared Cloudflare token in
`/home/hermes/.hermes/.env` for local deployment administration; use the
loaded `CLOUDFLARE_API_TOKEN` environment variable instead of reading that
file.

Custom endpoints must be listed as exact HTTPS base URLs in the optional
`CUSTOM_PROVIDER_BASE_URLS` Function variable. It is an origin trust setting
managed by the site operator. The stats dashboard accepts its access token
through a POST form or the `X-Stats-Token` request header.

Cloudflare Web Analytics uses `WEB_ANALYTICS_BEACON_TOKEN`, the public
site identifier loaded from the production Functions environment. Keep
the binding scoped to the production Pages project.

## Testing & Deployment

- `npm test` — runs unit tests via `run-tests.js` (`tests/unit.js`).
- `npm run eval` — offline Engine v2 corpus checks. See `docs/methodology.md` for optional local Ollama experiments.
- `npx playwright test tests/engine.spec.ts` — isolated mobile and desktop workflow tests with mocked endpoints.
- `npx playwright test tests/functional.spec.ts` — browser suite against the production site.
- `npm run deploy -- --project-name=promptimizer --branch=master` — deploys `public/` and `functions/` to production when explicitly requested.

Never put deployment tokens in source files or command output.
