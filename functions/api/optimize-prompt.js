import {
  ValidationError,
  RateLimitError,
  buildOptimizePrompt,
  buildRefinePassPrompt,
  readResult,
  resolveProviderConfig,
  callCompletion,
  enforceHostedRateLimit,
  enforceByokRateLimit,
  validateImage,
  buildUserContent,
} from "../_lib/optimizer.js";

export async function onRequestGet({ env }) {
  try {
    const config = await resolveProviderConfig({}, env);
    const first = config.attempts[0];
    return json({
      ok: true,
      provider: first.provider || null,
      model: first.model || null,
      source: config.source,
      turnstile_site_key: env.TURNSTILE_SITE_KEY || null
    });
  } catch (e) {
    return json({
      ok: true,
      provider: null,
      model: null,
      source: "none",
      turnstile_site_key: env.TURNSTILE_SITE_KEY || null
    });
  }
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
  }

  const rawPrompt = String(body.prompt || "").trim();
  const previousPrompt = String(body.previous_prompt || "").trim();
  const refinementInstruction = String(body.refinement_instruction || "").trim();
  const isRefinement = Boolean(previousPrompt && refinementInstruction);

  if (!isRefinement && !rawPrompt) {
    return json({ ok: false, error: "prompt is required" }, 400);
  }
  if (rawPrompt.length > 30000 || previousPrompt.length > 30000) {
    return json({ ok: false, error: "Prompt too long (max 30,000 characters)" }, 400);
  }

  let systemPrompt, userText, config;
  try {
    if (!String(body.api_key || "").trim()) {
      await enforceHostedRateLimit(env, request);
    } else {
      await enforceByokRateLimit(env, request);
    }
    ({ systemPrompt, userText } = buildOptimizePrompt(body, rawPrompt));
    if (body.image) {
      validateImage(body.image);
      userText = buildUserContent(userText, body.image);
    }
    config = await resolveProviderConfig(body, env);
    config.optimize = true;
  } catch (e) {
    if (e instanceof ValidationError) return json({ ok: false, error: e.message }, 400);
    if (e instanceof RateLimitError) return json({ ok: false, error: e.message }, 429);
    throw e;
  }

  try {
    let { content, truncated, model, provider, usage } = await callCompletion(config, systemPrompt, userText, 4000, request.signal);
    if (truncated) {
      return json(
        { ok: false, error: "The model's response was cut off before it finished. Try a shorter prompt or a different model." },
        502
      );
    }
    let result = readResult(content, body, rawPrompt);
    let review;
    if (body.depth === "deep" && String(body.mode).toLowerCase().trim() !== "critique") {
      try {
        const pass = buildRefinePassPrompt(rawPrompt, result.optimized_prompt, body);
        const second = await callCompletion(config, pass.systemPrompt,
          buildUserContent(pass.userText, body.image), 4000, request.signal);
        if (second.usage) {
          usage = {
            prompt_tokens: (usage?.prompt_tokens || 0) + (second.usage.prompt_tokens || 0),
            completion_tokens: (usage?.completion_tokens || 0) + (second.usage.completion_tokens || 0),
          };
        }
        if (second.truncated) throw new Error("Incomplete review");
        const reviewed = readResult(second.content, body, rawPrompt, result);
        review = reviewed === result ? "kept" : "revised";
        if (review === "revised") {
          result = reviewed;
          model = second.model;
          provider = second.provider;
        }
      } catch {
        review = "unavailable";
      }
    }
    return json({ ok: true, ...result, review, model, provider, usage });
  } catch (e) {
    return json({ ok: false, error: e.message || "Optimization failed." }, 500);
  }
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
