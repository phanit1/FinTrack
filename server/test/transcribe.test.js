import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_TRANSCRIBE_AUDIO_BYTES,
  normaliseTranscribeMime,
  geminiAudioMime,
  validateTranscribeRequest,
  transcribePrompt,
  geminiTranscribeRequest,
  cleanTranscript,
} from "../src/logic.js";

// ~300 bytes of plausible base64 audio payload.
const clip = Buffer.alloc(300, 7).toString("base64");

test("mime normalisation strips codec params and lowercases", () => {
  assert.equal(normaliseTranscribeMime("audio/webm;codecs=opus"), "audio/webm");
  assert.equal(normaliseTranscribeMime("Audio/MP4"), "audio/mp4");
  assert.equal(normaliseTranscribeMime("audio/ogg; codecs=opus"), "audio/ogg");
  assert.equal(normaliseTranscribeMime("video/mp4"), null);
  assert.equal(normaliseTranscribeMime("audio/flac"), null);
  assert.equal(normaliseTranscribeMime(""), null);
  assert.equal(normaliseTranscribeMime(undefined), null);
});

test("Safari audio/mp4 maps to Gemini audio/m4a, others pass through", () => {
  assert.equal(geminiAudioMime("audio/mp4"), "audio/m4a");
  assert.equal(geminiAudioMime("audio/webm;codecs=opus"), "audio/webm");
  assert.equal(geminiAudioMime("audio/m4a"), "audio/m4a");
  assert.equal(geminiAudioMime("text/plain"), null);
});

test("valid Safari recording request passes with mapped mime", () => {
  const out = validateTranscribeRequest({ audioBase64: clip, mimeType: "audio/mp4", language: "te-IN" });
  assert.equal(out.ok, true);
  assert.equal(out.mimeType, "audio/mp4");
  assert.equal(out.geminiMimeType, "audio/m4a");
  assert.equal(out.language, "te-IN");
  assert.equal(out.audioBytes, 300);
});

test("language defaults to en-IN and rejects unsupported languages", () => {
  assert.equal(validateTranscribeRequest({ audioBase64: clip, mimeType: "audio/webm" }).language, "en-IN");
  const bad = validateTranscribeRequest({ audioBase64: clip, mimeType: "audio/webm", language: "fr-FR" });
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 400);
  assert.match(bad.error, /Unsupported voice language/);
});

test("unsupported or missing mime is rejected with the allowlist", () => {
  for (const mimeType of ["video/mp4", "", undefined, "application/octet-stream"]) {
    const out = validateTranscribeRequest({ audioBase64: clip, mimeType, language: "en-IN" });
    assert.equal(out.ok, false, String(mimeType));
    assert.equal(out.status, 400);
    assert.match(out.error, /Unsupported audio format/);
  }
});

test("missing, malformed or data-URL base64 is rejected", () => {
  for (const audioBase64 of ["", undefined, 42, "not base64!!", `data:audio/mp4;base64,${clip}`, clip.slice(1)]) {
    const out = validateTranscribeRequest({ audioBase64, mimeType: "audio/mp4", language: "en-IN" });
    assert.equal(out.ok, false, String(audioBase64).slice(0, 30));
    assert.equal(out.status, 400);
  }
});

test("oversized audio is rejected 413; cap fits the 2mb JSON body limit", () => {
  const big = Buffer.alloc(MAX_TRANSCRIBE_AUDIO_BYTES + 3, 1).toString("base64");
  const out = validateTranscribeRequest({ audioBase64: big, mimeType: "audio/mp4", language: "en-IN" });
  assert.equal(out.ok, false);
  assert.equal(out.status, 413);
  assert.match(out.error, /too large/);
  // base64 inflates by 4/3: a max-size clip must stay under express.json 2mb.
  const maxBase64Length = Math.ceil(MAX_TRANSCRIBE_AUDIO_BYTES / 3) * 4;
  assert.ok(maxBase64Length < 2 * 1024 * 1024 - 1024);
  // Exactly at the cap is accepted.
  const atCap = Buffer.alloc(MAX_TRANSCRIBE_AUDIO_BYTES, 1).toString("base64");
  assert.equal(validateTranscribeRequest({ audioBase64: atCap, mimeType: "audio/mp4" }).ok, true);
});

test("empty/too-short recordings are rejected clearly", () => {
  const tiny = Buffer.alloc(10, 1).toString("base64");
  const out = validateTranscribeRequest({ audioBase64: tiny, mimeType: "audio/mp4" });
  assert.equal(out.ok, false);
  assert.match(out.error, /too short/);
});

test("transcribe prompt is verbatim-only with language hint and amounts preserved", () => {
  const prompt = transcribePrompt("hi-IN");
  assert.match(prompt, /verbatim/);
  assert.match(prompt, /Hindi \(hi-IN\)/);
  assert.match(prompt, /preserve numbers and amounts/);
  assert.match(prompt, /ONLY the transcript/);
  assert.match(transcribePrompt("xx"), /Indian English/);
});

test("Gemini request carries prompt + inlineData with mapped mime", () => {
  const body = geminiTranscribeRequest({ audioBase64: clip, mimeType: "audio/mp4", language: "en-IN" });
  const parts = body.contents[0].parts;
  assert.match(parts[0].text, /Transcribe this audio verbatim/);
  assert.deepEqual(parts[1], { inlineData: { mimeType: "audio/m4a", data: clip } });
  assert.equal(body.generationConfig.temperature, 0);
});

test("cleanTranscript strips labels/quotes and treats no-speech as empty", () => {
  assert.equal(cleanTranscript("  Add expense 500 rupees  "), "Add expense 500 rupees");
  assert.equal(cleanTranscript('Transcript: "Add expense 500"'), "Add expense 500");
  assert.equal(cleanTranscript(""), "");
  assert.equal(cleanTranscript(undefined), "");
  assert.equal(cleanTranscript("[no speech]"), "");
  assert.equal(cleanTranscript("No intelligible speech."), "");
});
