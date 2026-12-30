import { json, validationResponse } from "../../_lib/http.js";
import { authorizeOptimizeRequest, readOptimizeRequest } from "../../_lib/optimize-request.js";
import {
  ValidationError,
  RateLimitError,
  buildOptimizePrompt,
  readResult,
  resolveProviderConfig,
  streamCompletion,
  validateImage,
  buildUserContent,
} from "../../_lib/optimizer.js";

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await readOptimizeRequest(request);
  } catch (e) {
    return validationResponse(e);
  }

  const rawPrompt = String(body.prompt || "").trim();
  if (!rawPrompt) return json({ ok: false, error: "prompt is required" }, 400);
  if (rawPrompt.length > 30000 || String(body.previous_prompt || "").length > 30000) {
    return json({ ok: false, error: "Prompt too long (max 30,000 characters)" }, 400);
  }
  if (body.depth === "deep") {
    return json({ ok: false, error: "Deep mode is not supported on the streaming endpoint." }, 400);
  }

  let systemPrompt, userText, config;
  try {
    await authorizeOptimizeRequest(body, request, env);
    ({ systemPrompt, userText } = buildOptimizePrompt(body, rawPrompt));
    if (body.image) {
      validateImage(body.image);
      userText = buildUserContent(userText, body.image);
    }
    config = await resolveProviderConfig(body, env, { signal: request.signal });
    config.optimize = true;
  } catch (e) {
    if (e instanceof ValidationError) return json({ ok: false, error: e.message }, 400);
    if (e instanceof RateLimitError) return json({ ok: false, error: e.message }, 429);
    return json({ ok: false, error: "Request setup is temporarily unavailable." }, 503);
  }

  const encoder = new TextEncoder();
  const cancellation = new AbortController();
  const signal = AbortSignal.any([request.signal, cancellation.signal]);
  const stream = new ReadableStream({
    cancel() { cancellation.abort(); },
    async start(controller) {
      const send = (event, data) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      let fullText = [];
      try {
        const { truncated, model, provider, usage } = await streamCompletion(config, systemPrompt, userText, 4000, (piece) => {
          fullText.push(piece);
          send("chunk", { text: piece });
        }, signal, () => {
          // A new provider attempt is starting to stream. Discard anything a
          // previously-failed attempt already emitted so the final parse and the
          // client view don't concatenate a partial response with the new one.
          fullText = [];
          send("reset", {});
        });
        if (truncated) {
          send("error", {
            error: "The model's response was cut off before it finished. Try a shorter prompt or a different model.",
          });
        } else {
          send("done", { ...readResult(fullText.join(""), body, rawPrompt), model, provider, usage });
        }
      } catch (e) {
        if (signal.aborted) {
          try { controller.close(); } catch (closeErr) {}
          return;
        }
        send("error", { error: e instanceof ValidationError ? e.message : "Optimization failed or the provider stream ended early. Try again or switch models." });
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
