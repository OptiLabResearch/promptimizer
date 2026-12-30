import { enforceByokRateLimit, RateLimitError } from "../_lib/optimizer.js";
import { json, readJsonObject, validationResponse } from "../_lib/http.js";
import { eventNames } from "../_lib/events.js";

const identifier = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return json({ ok: false, error: "Cross-origin events are unsupported." }, 403);
  }
  if (!env.ANALYTICS) {
    return json({ ok: false, error: "Usage analytics is unavailable." }, 503);
  }

  try {
    await enforceByokRateLimit(env, request);
  } catch (error) {
    if (error instanceof RateLimitError) {
      return json({ ok: false, error: "Too many events. Try again later." }, 429);
    }
    throw error;
  }

  let body;
  try {
    body = await readJsonObject(request, 1024);
  } catch (error) {
    return validationResponse(error);
  }
  const { event, sessionId, visitorId, pasteToCopyTime } = body;
  if (!eventNames.has(event) || typeof sessionId !== "string" || !identifier.test(sessionId) ||
      typeof visitorId !== "string" || !identifier.test(visitorId)) {
    return json({ ok: false, error: "Invalid analytics event." }, 400);
  }
  const timing = event === "copy" && Number.isFinite(pasteToCopyTime) &&
    pasteToCopyTime > 0 && pasteToCopyTime <= 86400000 ? pasteToCopyTime : 0;
  try {
    env.ANALYTICS.writeDataPoint({
      blobs: [event, sessionId, visitorId],
      doubles: [timing],
      indexes: ["v1"],
    });
  } catch {
    console.error("Analytics event write failed.");
    return json({ ok: false, error: "Usage analytics is unavailable." }, 503);
  }
  return json({ ok: true });
}
