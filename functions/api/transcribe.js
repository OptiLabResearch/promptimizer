import { json, readBody, PayloadTooLargeError } from "../_lib/http.js";
import { enforceHostedRateLimit, RateLimitError } from "../_lib/optimizer.js";

const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB
const GROQ_TRANSCRIBE_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const WHISPER_MODEL = "whisper-large-v3-turbo";

function pickGroqKey(env) {
  const raw = String(env.GROQ_API_KEY || env.GROQ_KEY || "").trim();
  if (!raw) return "";
  const pool = raw.split(",").map((k) => k.trim()).filter(Boolean);
  if (!pool.length) return "";
  return pool[Math.floor(Math.random() * pool.length)];
}

export async function onRequestPost({ request, env }) {
  try {
    await enforceHostedRateLimit(env, request);
  } catch (e) {
    if (e instanceof RateLimitError) {
      return json({ ok: false, error: "Too many requests — please slow down." }, 429);
    }
  }

  const apiKey = pickGroqKey(env);
  if (!apiKey) {
    return json({ ok: false, error: "Transcription is not configured on this server." }, 503);
  }

  let form;
  try {
    const body = await readBody(request, MAX_AUDIO_BYTES + 64 * 1024);
    form = await new Response(body, { headers: { "Content-Type": request.headers.get("content-type") || "" } }).formData();
  } catch (e) {
    if (e instanceof PayloadTooLargeError) return json({ ok: false, error: "Audio file is too large (max 5 MB)." }, 413);
    return json({ ok: false, error: "Expected multipart/form-data with an audio file." }, 400);
  }

  const audio = form.get("audio");
  if (!audio || typeof audio === "string" || typeof audio.arrayBuffer !== "function") {
    return json({ ok: false, error: "Missing audio file." }, 400);
  }

  if (audio.size === 0) {
    return json({ ok: false, error: "Audio recording was empty." }, 400);
  }

  if (audio.size > MAX_AUDIO_BYTES) {
    return json({ ok: false, error: "Audio file is too large (max 5 MB)." }, 413);
  }

  const upstreamForm = new FormData();
  const filename = audio.name || "recording.webm";
  upstreamForm.append("file", audio, filename);
  upstreamForm.append("model", WHISPER_MODEL);
  upstreamForm.append("response_format", "json");

  const language = String(form.get("language") || "").trim();
  if (language && /^[a-z]{2}(-[A-Za-z]{2})?$/.test(language)) {
    upstreamForm.append("language", language.slice(0, 2).toLowerCase());
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 20000);

  try {
    const resp = await fetch(GROQ_TRANSCRIBE_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: upstreamForm,
      signal: AbortSignal.any([request.signal, controller.signal]),
      redirect: "manual",
    });

    if (!resp.ok) {
      void resp.body?.cancel().catch(() => {});
      console.warn(`Transcription provider HTTP ${resp.status}.`);
      return json({ ok: false, error: `Transcription service error (${resp.status}).` }, 502);
    }

    const data = await resp.json();
    if (typeof data?.text !== "string") throw new Error("Missing transcript");
    return json({ ok: true, text: data.text.trim() });
  } catch (e) {
    const isAbort = e && e.name === "AbortError";
    return json(
      { ok: false, error: isAbort ? "Transcription timed out. Try a shorter clip." : "Transcription failed." },
      isAbort ? 504 : 502
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
