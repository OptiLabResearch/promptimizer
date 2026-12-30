import { enforceByokRateLimit, RateLimitError } from "../_lib/optimizer.js";

export async function onRequestPost({ request, env }) {
  if (!env.ANALYTICS) {
    return json({ ok: false, error: "Analytics Engine binding 'ANALYTICS' is not configured." }, 500);
  }

  try {
    await enforceByokRateLimit(env, request);
  } catch (e) {
    if (e instanceof RateLimitError) {
      return json({ ok: false, error: "Too many events — slow down." }, 429);
    }
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
  }

  if (!body || typeof body !== "object") {
    return json({ ok: false, error: "Invalid request body" }, 400);
  }

  try {
    const { event, sessionId, visitorId, pasteToCopyTime } = body;

    if (!event) {
      return json({ ok: false, error: "Missing required parameter: event" }, 400);
    }

    env.ANALYTICS.writeDataPoint({
      blobs: [
        String(event).substring(0, 100),
        String(sessionId || "").substring(0, 100),
        String(visitorId || "").substring(0, 100),
      ],
      doubles: [
        Number.isFinite(pasteToCopyTime) ? pasteToCopyTime : 0,
      ],
      indexes: [
        "v1",
      ]
    });

    return json({ ok: true });
  } catch (err) {
    console.error("Event ingestion failed:", err && err.message ? err.message : err);
    return json({ ok: false, error: "Internal server error" }, 500);
  }
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}
