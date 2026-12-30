# Promptimizer — Project Guidelines

This is a Cloudflare Pages project. Run local commands from the repository
root (`/srv/projects/shared/promptimizer-optilab` during OptiLab replay, or
the live checkout root). See [docs/DESIGN.md](docs/DESIGN.md) for the
`web-themes` appearance and token design brief.

## Credentials and Environment

Cloudflare Wrangler's canonical local secrets file is the repo-root `.dev.vars`; it is ignored by git. Use environment variables, never open, print, copy, or commit the credential file.

The project uses:

- `GROQ_API_KEY`
- `GOOGLE_API_KEY`
- `NVIDIA_API_KEY`
- `OPENROUTER_API_KEY`
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `STATS_TOKEN`

For local Pages Functions development, use `npm run dev`; Wrangler reads `.dev.vars`. If a command reports a missing credential, report only the missing variable name. Hermes also manages the shared Cloudflare token in `/root/.hermes/.env` for local deployment administration; use the loaded `CLOUDFLARE_API_TOKEN` environment variable instead of reading that file.

## Deployment

Use `npm test` for the browser test suite and `npm run deploy` for an explicitly requested Cloudflare deployment. Never put deployment tokens in source files or command output.
