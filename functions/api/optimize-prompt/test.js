import {
  ValidationError,
  RateLimitError,
  resolveProviderConfig,
  callCompletion,
  enforceHostedRateLimit,
  enforceByokRateLimit,
} from "../../_lib/optimizer.js";

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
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
    if (!String(body.api_key || "").trim()) {
      await enforceHostedRateLimit(env, request);
    } else {
      await enforceByokRateLimit(env, request);
    }
    config = await resolveProviderConfig(body, env);
  } catch (e) {
    if (e instanceof ValidationError) return json({ ok: false, error: e.message }, 400);
    if (e instanceof RateLimitError) return json({ ok: false, error: e.message }, 429);
    throw e;
  }

  try {
    const limit = [1000, 4000, 8000].includes(body.max_tokens) ? body.max_tokens : 4000;
    // Pin both requests to a single configured route. A mixed fallback is not a fair comparison.
    const attempt = config.attempts.find(a => a.model !== "openrouter/free");
    if (!attempt) throw new Error("Choose a specific comparison model in API settings.");
    const pinned = { ...config, attempts: [attempt] };
    const [originalResult, optimizedResult] = await Promise.all(
      [original, optimized].map(text => callCompletion(pinned, "", text, limit, request.signal))
    );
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

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
