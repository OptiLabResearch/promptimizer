import { readJsonObject } from "./http.js";
import {
  ValidationError, enforceByokRateLimit, enforceHostedRateLimit,
} from "./optimizer.js";

const requestLimit = 11 * 1024 * 1024;
const textFields = [
  "prompt", "original", "optimized", "previous_prompt", "refinement_instruction",
  "api_key", "provider", "model", "base_url", "image", "cf_turnstile_response",
  "mode", "depth", "intended_use", "target_model", "strength", "length",
];

export async function readOptimizeRequest(request, limit = requestLimit) {
  const body = await readJsonObject(request, limit);
  for (const field of textFields) {
    if (body[field] != null && typeof body[field] !== "string") {
      throw new ValidationError(`${field} must be a string.`);
    }
  }
  if (body.techniques != null && (!Array.isArray(body.techniques) ||
      body.techniques.some(technique => typeof technique !== "string"))) {
    throw new ValidationError("techniques must be an array of strings.");
  }
  return body;
}

export async function authorizeOptimizeRequest(body, request, env) {
  if (body.api_key?.trim()) {
    await enforceByokRateLimit(env, request);
  } else {
    await enforceHostedRateLimit(env, request);
  }
}
