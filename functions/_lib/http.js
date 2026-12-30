import { ValidationError } from "./engine.js";

export class PayloadTooLargeError extends ValidationError {}

export function json(data, status = 200) {
  return Response.json(data, { status });
}

export async function readBody(request, limit) {
  if (Number(request.headers.get("content-length")) > limit) {
    throw new PayloadTooLargeError("Request body is too large.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ValidationError("Request body is required.");
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        void reader.cancel().catch(() => {});
        throw new PayloadTooLargeError("Request body is too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new Blob(chunks);
}

export async function readJsonObject(request, limit) {
  let body;
  try {
    body = JSON.parse(await (await readBody(request, limit)).text());
  } catch (error) {
    if (error instanceof PayloadTooLargeError) throw error;
    throw new ValidationError("Invalid JSON body.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ValidationError("Expected a JSON object.");
  }
  return body;
}

export function validationResponse(error) {
  return json({ ok: false, error: error.message }, error instanceof PayloadTooLargeError ? 413 : 400);
}
