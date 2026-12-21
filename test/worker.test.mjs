import assert from "node:assert/strict";
import test from "node:test";
import { handleApi } from "../worker/index.mjs";

test("Worker rejects invalid and unknown API requests without contacting YouTube", async () => {
  const never = () => { throw new Error("Unexpected client invocation"); };
  for (const [path, status] of [
    ["/api/captions/invalid", 400],
    ["/api/captions/GJLlxj_dtq8/fetch?format=xml", 400],
    ["/api/unknown", 404],
  ]) {
    const result = await handleApi(new Request("https://example.com" + path), never);
    assert.equal(result.status, status);
  }
});

test("Worker serves transcript formats and metadata through the injected client", async () => {
  const transcript = { videoId: "GJLlxj_dtq8", language: "English", languageCode: "en",
    isGenerated: false, snippets: [{ text: "Hello", start: 0, duration: 2 }],
    toRawData() { return this.snippets; } };
  const client = () => ({ fetch: async () => transcript });
  const result = await handleApi(new Request("https://example.com/api/captions/GJLlxj_dtq8/fetch?format=srt"), client);
  assert.equal(result.status, 200);
  assert.match(await result.text(), /00:00:00,000 --> 00:00:02,000/);
  const json = await handleApi(new Request("https://example.com/api/captions/GJLlxj_dtq8/fetch"), client);
  assert.equal((await json.json()).snippets[0].text, "Hello");
});
