import { ValidationError, resultSchema } from "./engine.js";

// Shared prompt-building, response-parsing, and LLM-calling logic for the
// prompt optimizer API. Ported from hermes-webui's api/routes.py so this
// project can run standalone (no hermes-webui backend dependency).

export const PROVIDER_PRESETS = {
  groq: {
    label: "Groq",
    mode: "chat",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
  },
  openrouter: {
    label: "OpenRouter",
    mode: "chat",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "nvidia/nemotron-3-ultra-550b-a55b:free",
  },
  nvidia: {
    label: "NVIDIA NIM",
    mode: "chat",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    defaultModel: "minimaxai/minimax-m3",
  },
  google: {
    label: "Google Gemini",
    mode: "chat",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-3.5-flash",
  },
  openai: {
    label: "OpenAI",
    mode: "chat",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-5.4-mini",
  },
  anthropic: {
    label: "Anthropic",
    mode: "anthropic",
    baseUrl: "https://api.anthropic.com",
    defaultModel: "claude-haiku-4-5-20251001",
  },
  xai: {
    label: "xAI",
    mode: "chat",
    baseUrl: "https://api.x.ai/v1",
    defaultModel: "grok-4.3",
  },
  "opencode-go": {
    label: "Opencode Go",
    mode: "chat",
    baseUrl: "https://opencode.ai/zen/go/v1",
    defaultModel: "opencode-go/kimi-k2.7-code",
  },
  "opencode-zen": {
    label: "Opencode Zen",
    mode: "chat",
    baseUrl: "https://opencode.ai/zen/v1",
    defaultModel: "opencode/gpt-5.5",
  },
  cloudflare: {
    label: "Cloudflare Workers AI",
    mode: "chat",
    baseUrl: "",
    defaultModel: "",
  },
  custom: {
    label: "Custom (OpenAI-compatible)",
    mode: "chat",
    baseUrl: "",
    defaultModel: "",
  },
};

export { ValidationError, buildOptimizePrompt, buildRefinePassPrompt, parseDelimitedResponse, readResult } from "./engine.js";
export class RateLimitError extends Error {}

const RATE_LIMIT_CACHE_PREFIX = "https://promptimizer.local/ratelimit-";
const RATE_LIMIT_MINUTE_WINDOW_SECONDS = 60;
const RATE_LIMIT_MINUTE_MAX = 5;
const RATE_LIMIT_HOUR_WINDOW_SECONDS = 3600;
const RATE_LIMIT_HOUR_MAX = 20;
const RATE_LIMIT_LOCKOUT_SECONDS = 5 * 3600;

const BYOK_RATE_LIMIT_MINUTE_MAX = 30;
const BYOK_RATE_LIMIT_HOUR_MAX = 300;

const BYOK_HINT = "or add your own free API key in Settings — visit https://freellm.net/ for a list of current free-tier LLM API keys and instructions on how to get one.";

async function bumpRateLimitCount(cache, request, ttlSeconds) {
  const existing = await cache.match(request);
  let count = 0;
  if (existing) {
    const data = await existing.json().catch(() => ({ count: 0 }));
    count = data.count || 0;
  }
  count += 1;
  await cache.put(request, new Response(JSON.stringify({ count }), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": `max-age=${ttlSeconds}`,
    },
  }));
  return count;
}

// Two-tier per-IP abuse guard for requests that spend the site owner's shared
// hosted API keys (no body.api_key): a short burst cap plus a stricter hourly
// cap that, once tripped, locks the IP out for several hours rather than
// resetting on the next window. Uses the same Cache API mechanism as the
// circuit breaker above, so it needs no extra bindings; fails open if the
// Cache API isn't available (e.g. local dev) or errors.
//
// LIMITATION (IMPORTANT): caches.default is per-datacenter (per-colo). An
// attacker spread across colos gets these limits PER colo, not globally, and
// the lockout is also colo-local. This is a speed bump, not a real quota guard.
// For a global limit, front these endpoints with a Cloudflare WAF rate-limiting
// rule or move counters to KV / a
// Durable Object.
export async function enforceHostedRateLimit(env, request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";

  try {
    if (typeof caches === "undefined" || !caches.default) return;
    const cache = caches.default;

    const lockoutReq = new Request(`${RATE_LIMIT_CACHE_PREFIX}lockout-${ip}`);
    if (await cache.match(lockoutReq)) {
      throw new RateLimitError(
        `You've hit the shared free-key hourly limit and are temporarily paused. Please wait a few hours, ${BYOK_HINT}`
      );
    }

    const minuteWindow = Math.floor(Date.now() / (RATE_LIMIT_MINUTE_WINDOW_SECONDS * 1000));
    const hourWindow = Math.floor(Date.now() / (RATE_LIMIT_HOUR_WINDOW_SECONDS * 1000));
    const minuteReq = new Request(`${RATE_LIMIT_CACHE_PREFIX}min-${ip}-${minuteWindow}`);
    const hourReq = new Request(`${RATE_LIMIT_CACHE_PREFIX}hour-${ip}-${hourWindow}`);

    const [minuteCount, hourCount] = await Promise.all([
      bumpRateLimitCount(cache, minuteReq, RATE_LIMIT_MINUTE_WINDOW_SECONDS),
      bumpRateLimitCount(cache, hourReq, RATE_LIMIT_HOUR_WINDOW_SECONDS),
    ]);

    if (hourCount > RATE_LIMIT_HOUR_MAX) {
      await cache.put(lockoutReq, new Response("1", {
        headers: { "Cache-Control": `max-age=${RATE_LIMIT_LOCKOUT_SECONDS}` },
      }));
      throw new RateLimitError(
        `You've hit the shared free-key hourly limit. Please wait a few hours, ${BYOK_HINT}`
      );
    }

    if (minuteCount > RATE_LIMIT_MINUTE_MAX) {
      throw new RateLimitError(
        `Too many requests — please slow down and try again in a minute, ${BYOK_HINT}`
      );
    }
  } catch (e) {
    if (e instanceof RateLimitError) throw e;
    // Fail open on cache errors so the rate limiter itself never breaks the app.
  }
}

// Lighter always-on per-IP guard for BYOK requests. These spend the caller's
// own key, so the cap is generous — its only job is to stop the endpoint being
// used as a free anonymizing relay. Fails open on cache errors, like the hosted
// limiter. NOTE: like the hosted limiter, this is per-colo (Cache API is local
// to each datacenter); it is a speed bump, not a global guarantee. See TASK 8.
export async function enforceByokRateLimit(env, request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  try {
    if (typeof caches === "undefined" || !caches.default) return;
    const cache = caches.default;

    const minuteWindow = Math.floor(Date.now() / (RATE_LIMIT_MINUTE_WINDOW_SECONDS * 1000));
    const hourWindow = Math.floor(Date.now() / (RATE_LIMIT_HOUR_WINDOW_SECONDS * 1000));
    const minuteReq = new Request(`${RATE_LIMIT_CACHE_PREFIX}byok-min-${ip}-${minuteWindow}`);
    const hourReq = new Request(`${RATE_LIMIT_CACHE_PREFIX}byok-hour-${ip}-${hourWindow}`);

    const [minuteCount, hourCount] = await Promise.all([
      bumpRateLimitCount(cache, minuteReq, RATE_LIMIT_MINUTE_WINDOW_SECONDS),
      bumpRateLimitCount(cache, hourReq, RATE_LIMIT_HOUR_WINDOW_SECONDS),
    ]);

    if (hourCount > BYOK_RATE_LIMIT_HOUR_MAX || minuteCount > BYOK_RATE_LIMIT_MINUTE_MAX) {
      throw new RateLimitError("Too many requests — please slow down and try again shortly.");
    }
  } catch (e) {
    if (e instanceof RateLimitError) throw e;
    // Fail open on cache errors.
  }
}

// Vision support: matches Gemini 3.1 Flash-Lite's documented inline-upload
// limits (7 MB, PNG/JPEG/WEBP/HEIC/HEIF) since it's the default hosted model;
// other chat-mode providers with vision-capable models accept the same
// OpenAI-style image_url content part.
const SUPPORTED_IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "image/heic", "image/heif"];
const MAX_IMAGE_BYTES = 7 * 1024 * 1024;

export function validateImage(dataUrl) {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(String(dataUrl || ""));
  if (!match) throw new ValidationError("Image must be a base64 data URL.");
  const mimeType = match[1].toLowerCase();
  if (!SUPPORTED_IMAGE_MIME_TYPES.includes(mimeType)) {
    throw new ValidationError(`Unsupported image type "${mimeType}". Supported: PNG, JPEG, WEBP, HEIC, HEIF.`);
  }
  const encoded = match[2];
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  if (encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new ValidationError("Image contains invalid base64 data.");
  }
  if (encoded.length / 4 * 3 - padding > MAX_IMAGE_BYTES) {
    throw new ValidationError("Image is too large (max 7 MB).");
  }
}

// Wraps userText into an OpenAI-style multimodal content array when an image
// is attached; chat-mode providers accept content as either a plain string
// or an array of {type, ...} parts, so this stays a drop-in replacement.
export function buildUserContent(userText, image) {
  if (!image) return userText;
  return [
    { type: "text", text: userText },
    { type: "image_url", image_url: { url: image } },
  ];
}

const localMemoryCache = new Map();

// Short, non-reversible-in-practice tag distinguishing which pooled key an
// attempt used, so the circuit breaker mutes only that key, not the whole
// (provider, model) pair when other keys in the pool are still healthy.
function keyFingerprint(key) {
  return key ? key.slice(-6) : "nokey";
}

// Each (provider, model, key) mute lives under its own cache URL rather than
// a single shared JSON blob — otherwise every mute's Cache-Control: max-age
// would overwrite the whole blob's TTL, letting a later short mute (e.g. 10m
// for a timeout) truncate an earlier long one (e.g. 24h for a bad key).
function circuitCacheUrl(provider, model, keyTag) {
  return `https://promptimizer.local/circuit/${encodeURIComponent(provider)}/${encodeURIComponent(model)}/${encodeURIComponent(keyTag)}`;
}

async function getCircuitStatus(provider, model, keyTag) {
  const cacheKey = `${provider}:${model}:${keyTag}`;

  if (localMemoryCache.has(cacheKey)) {
    const expires = localMemoryCache.get(cacheKey);
    if (Date.now() < expires) return true;
    localMemoryCache.delete(cacheKey);
  }

  try {
    if (typeof caches !== "undefined" && caches.default) {
      const cache = caches.default;
      const response = await cache.match(new Request(circuitCacheUrl(provider, model, keyTag)));
      // Presence alone means still muted; the Cache API expires the entry
      // itself once Cache-Control: max-age elapses.
      if (response) return true;
    }
  } catch (e) {}
  return false;
}

async function muteModelInCircuit(provider, model, durationSeconds, keyTag) {
  const cacheKey = `${provider}:${model}:${keyTag}`;
  const expiresAt = Date.now() + (durationSeconds * 1000);

  localMemoryCache.set(cacheKey, expiresAt);

  try {
    if (typeof caches !== "undefined" && caches.default) {
      const cache = caches.default;
      const req = new Request(circuitCacheUrl(provider, model, keyTag));
      const response = new Response("1", {
        headers: { "Cache-Control": `max-age=${durationSeconds}` },
      });
      await cache.put(req, response);
    }
  } catch (e) {}
}

async function fetchActiveModelsForProvider(provider, baseUrl, apiKey, signal) {
  const cacheUrl = `https://promptimizer.local/catalog-cache-${provider}`;
  
  try {
    if (typeof caches !== "undefined" && caches.default) {
      const cache = caches.default;
      const cachedResp = await cache.match(new Request(cacheUrl));
      if (cachedResp) {
        return await cachedResp.json();
      }
    }
  } catch (e) {}

  try {
    const url = `${baseUrl.replace(/\/$/, "")}/models`;
    const headers = {
      "Content-Type": "application/json",
      ...(provider === "anthropic" 
        ? { "x-api-key": apiKey, "anthropic-version": "2023-06-01" }
        : { "Authorization": `Bearer ${apiKey}` })
    };
    
    const timeout = AbortSignal.timeout(2500);
    const resp = await fetch(url, {
      headers, signal: signal ? AbortSignal.any([signal, timeout]) : timeout, redirect: "error",
    });

    if (resp.ok) {
      const result = await resp.json();
      if (result) {
        const modelsList = Array.isArray(result.data) ? result.data : result;
        const activeSlugs = modelsList.map(m => String(m.id || m.model || "").trim()).filter(Boolean);

        if (activeSlugs.length > 0) {
          try {
            if (typeof caches !== "undefined" && caches.default) {
              const cache = caches.default;
              await cache.put(new Request(cacheUrl), new Response(JSON.stringify(activeSlugs), {
                headers: {
                  "Content-Type": "application/json",
                  "Cache-Control": "max-age=43200",
                }
              }));
            }
          } catch (e) {}
          return activeSlugs;
        }
      }
    }
  } catch (e) {
    console.warn(`Model catalog unavailable for ${provider}.`);
  }
  return null;
}

function getKeyPool(provider, env) {
  const cleanProviderName = provider.toUpperCase().replace(/[^A-Z0-9]/g, "_");
  const rawKey = env[`${cleanProviderName}_API_KEY`] ||
                 env[`${cleanProviderName}_KEY`];
  if (!rawKey) return [];

  // Split by comma in case of key pooling (e.g. key1,key2,key3)
  return rawKey.split(",").map(k => k.trim()).filter(Boolean);
}

function resolveKey(provider, env) {
  const keys = getKeyPool(provider, env);
  if (keys.length === 0) return null;

  // Pick a random key from the pool
  const randomIndex = Math.floor(Math.random() * keys.length);
  return keys[randomIndex];
}

// Allow only trusted HTTPS destinations configured by the operator. Checking
// the spelling of a caller-supplied hostname cannot constrain DNS resolution.
function trustedBaseUrl(rawUrl, env) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ValidationError("Base URL must be a valid HTTPS URL.");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new ValidationError("Base URL must use HTTPS without credentials, a query, or a fragment.");
  }
  const baseUrl = url.href.replace(/\/$/, "");
  const trusted = String(env.CUSTOM_PROVIDER_BASE_URLS || "").split(",").some(entry =>
    entry.trim().replace(/\/$/, "") === baseUrl);
  const preset = Object.values(PROVIDER_PRESETS).some(provider => provider.baseUrl === baseUrl);
  const workersAI = url.origin === "https://api.cloudflare.com" &&
    /^\/client\/v4\/accounts\/[a-f0-9]{32}\/ai\/v1$/i.test(baseUrl.slice(url.origin.length));
  if (!trusted && !preset && !workersAI) {
    throw new ValidationError("This custom base URL must be approved by the site operator.");
  }
  return baseUrl;
}

// Resolves which provider config to use: the caller's own key (BYO, from the
// request body) takes priority; otherwise fall back to a shared key from
// environment secrets (only present on the maintainer's hosted instance).
export async function resolveProviderConfig(body, env, { discoverModels = true, signal } = {}) {
  const bodyApiKey = String(body.api_key || "").trim();
  const bodyProvider = String(body.provider || "").trim().toLowerCase();
  const bodyModel = String(body.model || "").trim();
  const bodyBaseUrl = String(body.base_url || "").trim();

  // Set 26-second execution deadline for Cloudflare Pages (30-second max limit)
  const deadline = Date.now() + 26000;

  if (bodyApiKey) {
    const preset = Object.hasOwn(PROVIDER_PRESETS, bodyProvider) ? PROVIDER_PRESETS[bodyProvider] : null;
    const mode = preset ? preset.mode : "chat";
    const baseUrl = bodyBaseUrl || (preset ? preset.baseUrl : "");
    const model = bodyModel || (preset ? preset.defaultModel : "");
    if (!baseUrl) throw new ValidationError("A base URL is required for a custom provider.");
    if (!model) throw new ValidationError("A model is required.");
    return { attempts: [{ mode, baseUrl: trustedBaseUrl(baseUrl, env), apiKey: bodyApiKey, model, provider: bodyProvider || "custom" }], source: "byo", deadline };
  }

  // No client key supplied — try the server's shared hosted-instance key(s).
  let sharedProviders = String(env.HOSTED_PROVIDER || "")
    .split(",")
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);

  if (bodyProvider && bodyProvider !== "custom") {
    if (sharedProviders.includes(bodyProvider)) {
      sharedProviders = [bodyProvider];
    } else {
      throw new ValidationError(`API key is required for provider "${bodyProvider}".`);
    }
  }

  // Pre-load catalogs in parallel to avoid sequential delay bottlenecks (skip 'google' since model names are static and API parameters differ)
  const catalogPromises = sharedProviders.map(async (provider) => {
    const preset = PROVIDER_PRESETS[provider];
    if (!discoverModels || !preset?.baseUrl || provider === "google") return null;
    
    const key = resolveKey(provider, env);
    if (key) {
      const activeList = await fetchActiveModelsForProvider(provider, preset.baseUrl, key, signal);
      return { provider, activeList };
    }
    return null;
  });

  const resolvedCatalogs = await Promise.all(catalogPromises);
  const catalogs = {};
  for (const item of resolvedCatalogs) {
    if (item && item.activeList) {
      catalogs[item.provider] = item.activeList;
    }
  }

  const attempts = [];
  for (let i = 0; i < sharedProviders.length; i++) {
    const provider = sharedProviders[i];
    const preset = PROVIDER_PRESETS[provider];
    if (!preset) continue;

    const cleanProviderName = provider.toUpperCase().replace(/[^A-Z0-9]/g, "_");
    const keyPool = getKeyPool(provider, env);
    // Bail out early if the provider has no key configured at all.
    if (keyPool.length === 0) continue;

    const rawModels = env[`HOSTED_MODEL_${cleanProviderName}`] || (i === 0 ? env.HOSTED_MODEL : "");
    const models = String(rawModels || "")
      .split(",")
      .map((m) => m.trim())
      .filter(Boolean);
    if (!models.length && preset.defaultModel) models.push(preset.defaultModel);

    for (const model of models) {
      // If the client requested a specific model for this hosted provider, skip other models
      if (bodyModel && bodyModel !== model) {
        continue;
      }
      // If the official catalog was fetched successfully and this model is not in it, skip it
      if (!bodyModel && catalogs[provider] && !catalogs[provider].includes(model) &&
          models.some(candidate => catalogs[provider].includes(candidate))) {
        continue;
      }
      // Pick a key from the pool without eagerly calling Cache API for every
      // (provider, model, key) combination — eager checks blow Cloudflare
      // Workers' 50-subrequest limit on the free plan. Circuit-breaker status
      // is checked lazily in executeWithFallback() instead.
      const key = keyPool[Math.floor(Math.random() * keyPool.length)];
      attempts.push({ mode: preset.mode, baseUrl: preset.baseUrl, apiKey: key, model, provider });
    }
  }

  if (attempts.length) return { attempts, source: "hosted", deadline };

  throw new ValidationError(
    "No API key configured. Add your own key in Settings, or ask the site owner to configure a shared key."
  );
}

// Unknown OpenAI-compatible endpoints get the portable request shape.
export function modelCapabilities({ provider, model = "", mode }) {
  const openai = provider === "openai";
  const reasoning = openai && /^(gpt-[56]|o[134])/.test(model);
  const schema = (openai && /^(gpt-4o(-mini)?$|gpt-4\.1|gpt-5|o[34])/.test(model)) ||
    (provider === "google" && /^gemini-(2\.5|3)/.test(model)) ||
    (provider === "groq" && /^openai\/gpt-oss-(20|120)b$/.test(model)) ||
    (mode === "anthropic" && /^claude-(haiku|sonnet|opus)-4-[5-9]/.test(model));
  return {
    schema, reasoning, streamSchema: schema && provider !== "groq",
    sampling: openai && !reasoning && /^gpt-4/.test(model),
    images: !/^(?:openai\/gpt-oss-|llama-3\.[13]-|o1-mini)/.test(model),
    streaming: !/^o1-(mini|preview)/.test(model),
    maxTokens: mode === "anthropic" && /^claude-3-haiku/.test(model) ? 4096 : 8192,
  };
}

export function prepareRequest(attempt, systemPrompt, userText, maxTokens, stream = false, optimize = false) {
  const caps = modelCapabilities(attempt);
  maxTokens = Math.min(maxTokens, caps.maxTokens);
  const structured = optimize && (stream ? caps.streamSchema : caps.schema);
  if (Array.isArray(userText) && !caps.images) throw new ValidationError("This model cannot process images.");
  if (stream && !caps.streaming) throw new ValidationError("Select a model that supports streaming or use Deep mode.");
  if (attempt.mode === "anthropic") {
    let content = userText;
    if (Array.isArray(userText)) {
      content = userText.map((part) => {
        if (part && part.type === "image_url" && part.image_url && typeof part.image_url.url === "string") {
          const match = /^data:([^;]+);base64,(.+)$/s.exec(part.image_url.url);
          if (match) {
            const mediaType = match[1].toLowerCase();
            if (mediaType === "image/heic" || mediaType === "image/heif") {
              throw new ValidationError("Anthropic does not support HEIC/HEIF images. Please upload PNG, JPEG, or WEBP.");
            }
            return {
              type: "image",
              source: {
                type: "base64",
                media_type: mediaType,
                data: match[2],
              },
            };
          }
        }
        return part;
      });
    }
    return {
      url: `${attempt.baseUrl.replace(/\/$/, "")}/v1/messages`,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": attempt.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: {
        model: attempt.model,
        ...(systemPrompt ? { system: systemPrompt } : {}),
        ...(structured ? { output_config: { format: { type: "json_schema", schema: resultSchema } } } : {}),
        messages: [{ role: "user", content }],
        max_tokens: maxTokens,
        ...(stream ? { stream: true } : {}),
      },
    };
  } else {
    const messages = [];
    if (systemPrompt) {
      messages.push({ role: "system", content: systemPrompt });
    }
    messages.push({ role: "user", content: userText });

    return {
      url: `${attempt.baseUrl.replace(/\/$/, "")}/chat/completions`,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${attempt.apiKey}`,
      },
      body: {
        model: attempt.model,
        messages,
        ...(caps.sampling && optimize ? { temperature: 0.2 } : {}),
        ...(caps.reasoning ? { max_completion_tokens: maxTokens } : { max_tokens: maxTokens }),
        ...(structured ? { response_format: {
          type: "json_schema", json_schema: { name: "optimization", strict: true, schema: resultSchema }
        }} : {}),
        ...(stream ? { stream: true, stream_options: { include_usage: true } } : {}),
      },
    };
  }
}

// Executes connection and retries config.attempts in order, providing robust connection timeouts
async function executeWithFallback(config, systemPrompt, userText, maxTokens, stream, signal, handler) {
  let lastError;
  const deadline = config.deadline || (Date.now() + 26000);
  const skippedMuted = [];
  const subrequestBudget = 16;
  let attemptsRun = 0;

  async function tryAttempt(attempt) {
    const now = Date.now();
    if (now >= deadline - 1000) {
      lastError = new Error("Execution budget exceeded (request timed out)");
      return { done: false, stop: true };
    }

    const controller = new AbortController();
    let abortHandler;
    if (signal) {
      if (signal.aborted) throw new Error("Request aborted");
      abortHandler = () => controller.abort();
      signal.addEventListener("abort", abortHandler);
    }

    // Connection timeout of 15 seconds, or remaining budget, whichever is smaller.
    const remainingTime = deadline - now;
    const currentTimeout = Math.min(15000, remainingTime);

    let timeoutId = setTimeout(() => controller.abort(), currentTimeout);
    const resetTimeout = () => {
      clearTimeout(timeoutId);
      const newRemaining = deadline - Date.now();
      if (newRemaining <= 0) {
        controller.abort();
      } else {
        timeoutId = setTimeout(() => controller.abort(), newRemaining);
      }
    };

    try {
      const { url, headers, body } = prepareRequest(attempt, systemPrompt, userText, maxTokens, stream, config.optimize);
      const send = () => fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
        redirect: "manual",
      });

      let resp = await send();
      // Some compatible gateways reject provider-specific schema fields.
      if ((resp.status === 400 || resp.status === 422) && (body.response_format || body.output_config)) {
        const reason = await resp.clone().text().catch(() => "");
        if (/response_format|output_config|json.schema|structured output/i.test(reason)) {
          delete body.response_format;
          delete body.output_config;
          resp = await send();
        }
      }
      if (!resp.ok) {
        const text = await resp.text().catch(() => "");
        // Tag invalid-key 400s so the circuit breaker can mute them the same
        // way as 401/403. Google often returns 400 "API key not valid" rather
        // than 401; without this, a dead Google key stays "active" and blocks
        // the rest of the hosted fallback chain.
        const invalidKey = resp.status === 400 && /api[_ ]key|invalid.?auth|unauthorized|permission/i.test(text);
        const tag = invalidKey ? " invalid_key" : "";
        throw new Error(`Upstream provider error (${resp.status})${tag}`);
      }

      const result = await handler(resp, attempt, resetTimeout, controller.signal);
      return { done: true, result };
    } catch (e) {
      lastError = e;
      if (signal?.aborted) return { done: false, stop: true };

      // Trigger Circuit Breaker Mute (only on hosted keys; never mute a user's own BYO key)
      if (config.source === "hosted") {
        try {
          const isTimeout = e.name === "AbortError" || /timeout|abort/i.test(e.message || "");
          const isRateLimit = /error \(429\)/i.test(e.message || "");
          const isAuthError = /error \(401\)|error \(403\)|invalid_key/i.test(e.message || "");
          const isServiceUnavailable = /error \(503\)|error \(500\)/i.test(e.message || "");

          const keyTag = keyFingerprint(attempt.apiKey);
          if (isAuthError) {
            await muteModelInCircuit(attempt.provider, attempt.model, 86400, keyTag);
          } else if (isRateLimit) {
            await muteModelInCircuit(attempt.provider, attempt.model, 3600, keyTag);
          } else if (isTimeout || isServiceUnavailable) {
            await muteModelInCircuit(attempt.provider, attempt.model, 600, keyTag);
          }
        } catch (muteErr) {
          // Fail silently so circuit breaker error doesn't hide the original API error
        }
      }
      return { done: false, stop: false };
    } finally {
      clearTimeout(timeoutId);
      if (signal && abortHandler) {
        signal.removeEventListener("abort", abortHandler);
      }
    }
  }

  for (const attempt of config.attempts) {
    if (attemptsRun >= subrequestBudget) break;
    // Check circuit breaker lazily so the happy path does ~1 Cache API lookup
    // instead of dozens up front.
    if (config.source === "hosted" && config.attempts.length > 1) {
      if (await getCircuitStatus(attempt.provider, attempt.model, keyFingerprint(attempt.apiKey))) {
        skippedMuted.push(attempt);
        continue;
      }
    }
    attemptsRun++;
    const outcome = await tryAttempt(attempt);
    if (outcome.done) return outcome.result;
    if (outcome.stop) break;
  }

  // Last-resort fallback: if every attempt was muted (and none succeeded), try muted attempts anyway.
  if (attemptsRun === 0 && skippedMuted.length > 0 && !signal?.aborted) {
    for (const attempt of skippedMuted) {
      if (attemptsRun >= 4) break;
      attemptsRun++;
      const outcome = await tryAttempt(attempt);
      if (outcome.done) return outcome.result;
      if (outcome.stop) break;
    }
  }

  throw lastError || new Error("No available upstream provider attempts.");
}

export async function callCompletion(config, systemPrompt, userText, maxTokens = 4000, signal = null) {
  return executeWithFallback(config, systemPrompt, userText, maxTokens, false, signal, async (resp, attempt) => {
    const data = await resp.json().catch(() => null);
    if (!data || typeof data !== "object") throw new Error("Invalid model response.");
    let content = "";
    let truncated = false;
    let usage = data.usage || null;

    if (attempt.mode === "anthropic") {
      content = (data.content || []).map((b) => b.text || "").join("").trim();
      truncated = data.stop_reason === "max_tokens";
      if (data.usage) {
        usage = {
          prompt_tokens: data.usage.input_tokens || 0,
          completion_tokens: data.usage.output_tokens || 0
        };
      }
    } else {
      const choice = (data.choices || [])[0] || {};
      content = String(choice.message?.content || "").trim();
      truncated = String(choice.finish_reason || "") === "length";
    }

    if (!content && !truncated) throw new Error("Empty model response.");
    return { content, truncated, model: data.model || attempt.model, actualModel: data.model || attempt.model, provider: attempt.provider, usage };
  });
}

export async function streamCompletion(config, systemPrompt, userText, maxTokens = 4000, onChunk, signal = null, onAttemptStart = null) {
  return executeWithFallback(config, systemPrompt, userText, maxTokens, true, signal, async (resp, attempt, resetTimeout, executionSignal) => {
    if (!resp.body) throw new Error("Response body is null");
    if (onAttemptStart) onAttemptStart();
    let truncated = false;
    let usage = null;
    let completed = false;
    let actualModel = attempt.model;

    for await (const event of iterSseEvents(resp.body, executionSignal)) {
      resetTimeout();
      if (event.data === "[DONE]") {
        completed = true;
        break;
      }
      let data;
      try {
        data = JSON.parse(event.data);
      } catch (e) {
        continue;
      }

      if (!data || typeof data !== "object") continue;
      if (data.error || data.type === "error") throw new Error("Provider stream failed.");
      if (data.usage && attempt.mode !== "anthropic") {
        usage = data.usage;
      }

      if (attempt.mode === "anthropic") {
        if (data.message?.model) actualModel = data.message.model;
        if (data.type === "message_stop") completed = true;
        if (data.type === "message_start" && data.message?.usage) {
          usage = {
            prompt_tokens: data.message.usage.input_tokens || 0,
            completion_tokens: data.message.usage.output_tokens || 0
          };
        }
        if (data.type === "message_delta" && data.usage) {
          if (!usage) usage = { prompt_tokens: 0, completion_tokens: 0 };
          usage.completion_tokens = data.usage.output_tokens || 0;
        }
        if (data.type === "content_block_delta" && data.delta?.text) {
          onChunk(data.delta.text);
        }
        if (data.type === "message_delta" && data.delta?.stop_reason === "max_tokens") {
          truncated = true;
        }
      } else {
        const choice = (data.choices || [])[0];
        const piece = choice?.delta?.content;
        if (piece) onChunk(piece);
        if (data.model) actualModel = data.model;
        if (choice?.finish_reason) completed = true;
        if (choice?.finish_reason === "length") {
          truncated = true;
        }
      }
    }

    if (!completed) throw new Error("Provider stream ended early. Try again or switch models.");
    return { truncated, model: actualModel, provider: attempt.provider, usage };
  });
}

// Minimal SSE parser: yields {data} per message block. Handles \n\n and \r\n\r\n.
export async function* iterSseEvents(body, signal) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let finished = false;
  try {
    while (true) {
      if (signal?.aborted) throw new Error("Request aborted");
      const { value, done } = await reader.read();
      if (done) {
        finished = true;
        break;
      }
      buf += decoder.decode(value, { stream: true });

      let offset = 0;
      while (true) {
        const idx = buf.indexOf("\n\n", offset);
        let delimiterLen = 2;
        const crlfIdx = buf.indexOf("\r\n\r\n", offset);
        let chosenIdx = idx;
        if (crlfIdx !== -1 && (idx === -1 || crlfIdx < idx)) {
          chosenIdx = crlfIdx;
          delimiterLen = 4;
        }
        if (chosenIdx === -1) break;

        const raw = buf.slice(offset, chosenIdx);
        offset = chosenIdx + delimiterLen;

        const dataLines = raw.split(/\r?\n/).filter((l) => l.startsWith("data:"));
        if (!dataLines.length) continue;
        const data = dataLines.map((l) => l.slice(5).trim()).join("\n");
        yield { data };
      }
      if (offset > 0) {
        buf = buf.slice(offset);
      }
    }
    buf += decoder.decode();
    
    // Yield any remaining unparsed events from the stream termination flush
    const remaining = buf.trim();
    if (remaining.length > 0) {
      const dataLines = remaining.split(/\r?\n/).filter((l) => l.startsWith("data:"));
      if (dataLines.length) {
        yield { data: dataLines.map((l) => l.slice(5).trim()).join("\n") };
      }
    }
  } finally {
    if (!finished && reader.cancel) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
