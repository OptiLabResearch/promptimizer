# Choosing a Model and Provider

**Optimize for** tells the editor where you plan to use the finished prompt. The provider and model in **API settings** control which model writes the revision. In **Test Bench**, choose one model to run both prompts under the same token budget.

## Start with a shared model

Select **Use shared hosted key (if available)** and **Auto fallback**. The app tries the configured providers and models in order. The repository defaults are in [wrangler.toml](../wrangler.toml). The site operator can override them, and available models depend on provider access and limits.

If a shared model times out, select another available model in **Pick free AI model** or enter your own key.

## Use your own provider

Choose a provider from **API settings**, enter your key and confirm the model ID. For an OpenAI-compatible provider without a preset, select **Custom (OpenAI-compatible)** and enter the provider's base URL, key, and model ID.

Start with a model that follows instructions reliably at a latency you can work with. Check whether it preserves your requirements, examples, variables, and exclusions. Compare candidates on representative prompts before committing to one. See the [evaluation methodology](methodology.md) for a repeatable comparison.
