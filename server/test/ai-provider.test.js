import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanEnv,
  geminiModelCandidates,
  aiProviderError,
  sanitiseProviderMessage,
} from "../src/logic.js";

test("cleanEnv trims pasted whitespace and handles missing values", () => {
  assert.equal(cleanEnv("  AIza-key \n"), "AIza-key");
  assert.equal(cleanEnv(undefined), "");
  assert.equal(cleanEnv(null), "");
});

test("geminiModelCandidates puts configured model first, dedupes, trims", () => {
  assert.deepEqual(geminiModelCandidates(" gemini-3.5-flash-lite "), [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
  ]);
  assert.deepEqual(geminiModelCandidates("custom-model")[0], "custom-model");
  assert.equal(geminiModelCandidates("")[0], "gemini-3.5-flash-lite");
});

test("auth errors are specific and do not retry other models", () => {
  const e = aiProviderError({ status: 403, providerMessage: "API key not valid. Please pass a valid API key.", model: "gemini-3.5-flash-lite" });
  assert.equal(e.kind, "auth");
  assert.equal(e.retryNextModel, false);
  assert.match(e.message, /rejected the API key \(403\)/);
});

test("model-not-found and quota errors retry the next model", () => {
  const model = aiProviderError({ status: 404, providerMessage: "models/gemini-x is not found for API version v1beta", model: "gemini-x" });
  assert.equal(model.kind, "model");
  assert.equal(model.retryNextModel, true);
  const quota = aiProviderError({ status: 429, providerMessage: "Quota exceeded for quota metric", model: "gemini-3.5-flash-lite" });
  assert.equal(quota.kind, "quota");
  assert.equal(quota.retryNextModel, true);
  assert.match(quota.message, /quota\/rate limit reached \(429\)/);
});

test("empty and provider errors retry; plain 400 does not", () => {
  assert.equal(aiProviderError({ empty: true, model: "m" }).retryNextModel, true);
  assert.equal(aiProviderError({ status: 503, providerMessage: "overloaded", model: "m" }).retryNextModel, true);
  assert.equal(aiProviderError({ status: 400, providerMessage: "Invalid JSON payload", model: "m" }).retryNextModel, false);
});

test("sanitiseProviderMessage strips key-like values and truncates", () => {
  const out = sanitiseProviderMessage(`key AIzaSyABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890 ${"x".repeat(400)}`);
  assert.ok(!out.includes("AIzaSy"));
  assert.ok(out.length <= 240);
});

test("timeout errors do not escalate to a slower model", () => {
  const e = aiProviderError({ providerMessage: "request timed out", model: "gemini-3.8-flash" });
  assert.equal(e.kind, "timeout");
  assert.equal(e.retryNextModel, false);
  assert.match(e.message, /timed out \(model gemini-3\.8-flash\)/);
});
