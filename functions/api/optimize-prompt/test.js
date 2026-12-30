import { json, validationResponse } from "../../_lib/http.js";
import { authorizeOptimizeRequest, readOptimizeRequest } from "../../_lib/optimize-request.js";
import {
  ValidationError,
  RateLimitError,
  resolveProviderConfig,
  callCompletion,
} from "../../_lib/optimizer.js";

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await readOptimizeRequest(request, 512 * 1024);
  } catch (e) {
    return validationResponse(e);
  }

  const original = String(body.original || "").trim();
  const optimized = String(body.optimized || "").trim();
  if (!original || !optimized) {
    return json({ ok: false, error: "original and optimized are both required" }, 400);
  }
  if (original.length > 30000 || optimized.length > 30000) {
    return json({ ok: false, error: "Prompt too long (max 30,000 characters)" }, 400);
  }

  let config;
  try {
    await authorizeOptimizeRequest(body, request, env);
    config = await resolveProviderConfig(body, env, { signal: request.signal });
  } catch (e) {
    if (e instanceof ValidationError) return json({ ok: false, error: e.message }, 400);
    if (e instanceof RateLimitError) return json({ ok: false, error: e.message }, 429);
    return json({ ok: false, error: "Request setup is temporarily unavailable." }, 503);
  }

  try {
    const limit = [1000, 4000, 8000].includes(body.max_tokens) ? body.max_tokens : 4000;
    // Pin both requests to a single configured route. A mixed fallback is not a fair comparison.
    const attempt = config.attempts.find(a => a.model !== "openrouter/free");
    if (!attempt) throw new Error("Choose a specific comparison model in API settings.");
    const pinned = { ...config, attempts: [attempt] };
    const cancellation = new AbortController();
    const signal = AbortSignal.any([request.signal, cancellation.signal]);
    let results;
    try {
      results = await Promise.all(
        [original, optimized].map(text => callCompletion(pinned, "", text, limit, signal))
      );
    } catch (error) {
      cancellation.abort();
      throw error;
    }
    const [originalResult, optimizedResult] = results;
    if (originalResult.actualModel !== optimizedResult.actualModel) {
      throw new Error("The provider returned different models. Choose a fixed model in API settings.");
    }
    return json({
      ok: true,
      provider: attempt.provider, model: originalResult.actualModel,
      original_usage: originalResult.usage, optimized_usage: optimizedResult.usage,
      original_output: originalResult.content,
      optimized_output: optimizedResult.content,
      original_truncated: originalResult.truncated,
      optimized_truncated: optimizedResult.truncated,
    });
  } catch (e) {
    return json({ ok: false, error: e.message || "Test run failed." }, 500);
  }
}
