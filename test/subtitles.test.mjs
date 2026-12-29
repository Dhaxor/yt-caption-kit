import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { formatCaptions, maxBytes, parseCaptions } from "../public/js/subtitles.js";

const srt = "1\r\n00:00:02,000 --> 00:00:03,555\r\nFrame the window.\r\n\r\n2\r\n00:00:03,250 --> 01:03:07,502\r\nMove the lamp\r\nto the left.";
const vtt = `\ufeffWEBVTT workshop
Kind: captions
Language: en

NOTE keep out of the transcript
A note.

STYLE
::cue { color: white }

REGION
id:main

scene-a
00:02.000 --> 00:03.555 align:start position:5%
<c.intro>Frame the <i>window</i>.</c>

00:03.250 --> 01:03:07.502
Move <00:03.600>the lamp
to the left.`;

test("SRT and WebVTT read the same multiline captions and overlaps in milliseconds", () => {
  const cues = parseCaptions(srt);
  assert.deepEqual(parseCaptions(vtt), cues);
  assert.deepEqual(cues, [
    { start: 2000, end: 3555, text: "Frame the window." },
    { start: 3250, end: 3787502, text: "Move the lamp\nto the left." },
  ]);
  assert.equal(formatCaptions(cues, "txt"), "Frame the window.\nMove the lamp to the left.\n");
});

test("format changes preserve text and exact timings without rounding", () => {
  const cues = parseCaptions(srt);
  const web = formatCaptions(cues, "vtt");
  assert.match(web, /^WEBVTT\n\n00:00:02\.000 --> 00:00:03\.555\n/);
  assert.deepEqual(parseCaptions(web), cues);
  const sub = formatCaptions(parseCaptions(web), "srt");
  assert.equal(sub, srt.replaceAll("\r", "") + "\n");
  assert.deepEqual(parseCaptions(sub), cues);
  assert.throws(() => formatCaptions(cues, "pdf"), /Choose TXT/);
});

test("speaker names, accents, entities, repeated words and literal tags stay readable", () => {
  const data = parseCaptions("WEBVTT\n\n00:00.000 --> 00:03.600\n<v Zoë>Wait, wait. 5 &lt; 8 &amp; &#x1F4A1;</v>\n\n00:03.650 --> 00:04.200\n&lt;button&gt;Olá&lt;/button&gt;");
  assert.equal(formatCaptions(data, "txt"), "[Zoë] Wait, wait. 5 < 8 & 💡\n<button>Olá</button>\n");
  for (const type of ["srt", "vtt"]) {
    const result = formatCaptions(data, type);
    assert.ok(!result.includes("<button>"));
    assert.deepEqual(parseCaptions(result), data);
  }
});

test("missing and malformed captions fail explicitly instead of losing lines", () => {
  for (const [source, reason] of [
    ["", /Choose/], ["WEBVTT\n\nNOTE no cues", /No timed/],
    ["WEBVTT\n00:01.000 --> 00:02.000\nMissing gap", /blank line/],
    ["Some text", /caption 1/],
    ["00:01.000 --> 00:01.000\nToo short", /later/],
    ["00:01.000 --> 00:00.999\nBackwards", /later/],
    ["00:02.000 --> 00:60.001\nInvalid seconds", /timestamp/],
    ["00:01.000 --> 00:02.000", /Add text/],
    ["00:01.000 --> 00:02.000\nMissing gap\n00:02.100 --> 00:05.000\nNext", /blank line/],
    ["00:01.000 --> 00:02.000\nOne\n\n00:00.500 --> 00:03.000\nTwo", /out of order/],
    ["\u0000", /UTF-8/], ["\ufffd", /UTF-8/], ["é".repeat(maxBytes / 2 + 1), /2 MB/],
  ]) assert.throws(() => parseCaptions(source), reason);
});

test("the converter is discoverable, self-contained and protected from network uploads", () => {
  const file = (path) => readFileSync(new URL("../public/" + path, import.meta.url), "utf8");
  const route = "/tools/subtitle-converter";
  const site = "https://getyttranscripts.com";
  const xml = file("sitemap.xml");
  const pages = Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g), (item) => item[1]);
  assert.ok(pages.includes(site + route));
  assert.equal(new Set(pages).size, pages.length);
  for (const page of pages) {
    assert.ok(page.startsWith(site + "/"));
    const path = new URL(page).pathname;
    const html = file(path === "/" ? "index.html" : path.slice(1) + ".html");
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
    assert.equal((html.match(/rel="canonical"/g) ?? []).length, 1);
    assert.ok(html.includes(`rel="canonical" href="${page}"`));
    assert.doesNotMatch(html, /name="robots"[^>]+noindex/);
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) {
      assert.ok(html.includes(`id="${id}"`), `Missing section #${id} on ${page}`);
    }
    if (path !== route) assert.ok(html.includes(`href="${route}"`));
  }
  const html = file("tools/subtitle-converter.html");
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /form-action 'none'/);
  assert.doesNotMatch(html, /<script\b[^>]*src="https?:|<form\b/);
  const code = file("js/subtitles.js") + file("js/converter.js");
  assert.doesNotMatch(code, /fetch\(|XMLHttpRequest|sendBeacon|\.innerHTML|localStorage/);
  assert.doesNotMatch(file("index.html"), /BreadcrumbList|any YouTube video|cdn\.vercel-insights/);
});
