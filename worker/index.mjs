import { YtCaptionKit } from "../dist/src/api.js";
import { extractVideoId } from "../dist/src/utils.js";
import { SRTFormatter, TextFormatter, WebVTTFormatter } from "../dist/src/formatters.js";

const userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

class FetchClient {
  cookies = new Map();
  setCookie(name, value) { this.cookies.set(name, value); }
  get(url) { return this.request(url, "GET"); }
  postJson(url, body) { return this.request(url, "POST", JSON.stringify(body)); }
  async request(url, method, body) {
    const headers = { "User-Agent": userAgent, "Accept-Language": "en-US" };
    if (body) headers["Content-Type"] = "application/json";
    if (this.cookies.size) headers.Cookie = [...this.cookies].map(([k, v]) => k + "=" + v).join("; ");
    const response = await fetch(url, { method, body, headers, redirect: "follow", signal: AbortSignal.timeout(30000) });
    const content = await response.text();
    return {
      statusCode: response.status,
      headers: Object.fromEntries(response.headers),
      text: async () => content,
      json: async () => JSON.parse(content),
    };
  }
}

const language = /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})?$/;
const errors = {
  InvalidVideoId: [400, "Invalid YouTube video ID or URL."],
  VideoUnavailable: [404, "This video is no longer available."],
  TranscriptsDisabled: [404, "Subtitles are disabled for this video."],
  NoTranscriptFound: [404, "No transcript was found in the requested language(s)."],
  TranslationLanguageNotAvailable: [404, "The requested translation language is not available."],
  NotTranslatable: [400, "The selected transcript cannot be translated."],
  AgeRestricted: [403, "This video is age-restricted."],
  VideoUnplayable: [404, "This video is unplayable."],
  PoTokenRequired: [422, "This video requires a PO token."],
  IpBlocked: [503, "Temporarily unable to reach YouTube."],
  RequestBlocked: [503, "Temporarily unable to reach YouTube."],
  YouTubeRequestFailed: [502, "YouTube returned an unexpected response."],
  TimeoutError: [504, "The request to YouTube timed out."],
};

function json(data, status = 200, extra = {}) {
  return Response.json(data, { status, headers: {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Cache-Control": "no-store",
    ...extra,
  } });
}

export async function handleApi(request, makeClient = () => new YtCaptionKit({ httpClient: new FetchClient() })) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: {
    "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS",
  } });
  const match = /^\/api\/captions\/([^/]+)(\/fetch)?$/.exec(url.pathname);
  if (!match || request.method !== "GET") return json({ error: "Not found.", name: "NotFound" }, 404);
  let decoded;
  try { decoded = decodeURIComponent(match[1]); }
  catch { return json({ error: "Invalid YouTube video ID or URL.", name: "InvalidVideoId" }, 400); }
  const videoId = extractVideoId(decoded);
  if (!videoId) return json({ error: "Invalid YouTube video ID or URL.", name: "InvalidVideoId" }, 400);
  const lang = url.searchParams.get("lang") ?? undefined;
  const translateTo = url.searchParams.get("translateTo") ?? undefined;
  const format = url.searchParams.get("format") ?? "json";
  if (match[2] && ((lang !== undefined && !language.test(lang)) || (translateTo !== undefined && !language.test(translateTo)) || !["json", "srt", "webvtt", "text"].includes(format))) {
    return json({ error: "Invalid parameter.", name: "InvalidParameter" }, 400);
  }
  try {
    const yt = makeClient();
    const cache = { "Cache-Control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800" };
    if (!match[2]) {
      const list = await yt.list(videoId);
      const transcripts = [...list].map(({ language, languageCode, isGenerated, isTranslatable }) =>
        ({ language, languageCode, isGenerated, isTranslatable }));
      return json({ videoId, transcripts, translationLanguages: list.translationLanguages ?? [] }, 200, cache);
    }
    const transcript = await yt.fetch(videoId, { languages: lang ? [lang] : undefined, translateTo,
      preserveFormatting: url.searchParams.get("preserveFormatting") === "true" });
    const formatter = { srt: new SRTFormatter(), webvtt: new WebVTTFormatter(), text: new TextFormatter() }[format];
    if (formatter) {
      const type = { srt: "application/x-subrip", webvtt: "text/vtt", text: "text/plain" }[format];
      return new Response(formatter.formatTranscript(transcript), { headers: {
        ...cache, "Content-Type": type + "; charset=utf-8", "Access-Control-Allow-Origin": "*",
      } });
    }
    return json({ videoId: transcript.videoId, language: transcript.language, languageCode: transcript.languageCode,
      isGenerated: transcript.isGenerated, snippets: transcript.toRawData() }, 200, cache);
  } catch (error) {
    const [status, message] = errors[error?.name] ?? [500, "An unexpected error occurred."];
    return json({ error: message, name: errors[error?.name] ? error.name : "InternalError" }, status,
      status === 503 ? { "Retry-After": "30" } : {});
  }
}

const hits = new Map();
function limited(request) {
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const now = Date.now();
  let entry = hits.get(ip);
  if (!entry || entry.until <= now) {
    if (hits.size >= 10000) {
      for (const [key, value] of hits) if (value.until <= now) hits.delete(key);
      if (hits.size >= 10000) hits.delete(hits.keys().next().value);
    }
    entry = { count: 0, until: now + 60000 };
    hits.set(ip, entry);
  }
  return ++entry.count > 30;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/index.html" || /^\/(?:guides|tools)\/[^/]+\.html$/.test(url.pathname)) {
      url.pathname = url.pathname === "/index.html" ? "/" : url.pathname.slice(0, -5);
      return Response.redirect(url.toString(), 308);
    }
    let response = url.pathname.startsWith("/api/")
      ? limited(request) ? json({ error: "Too many requests. Please slow down.", name: "RateLimited" }, 429, { "Retry-After": "60" }) : await handleApi(request)
      : await env.ASSETS.fetch(request);
    // The Vercel analytics endpoint only exists on Vercel.
    if (url.pathname === "/" && response.body && response.headers.get("Content-Type")?.includes("text/html")) {
      response = new HTMLRewriter()
        .on("script[data-vercel-analytics]", { element(tag) { tag.remove(); } })
        .transform(response);
    }
    const result = new Response(response.body, response);
    result.headers.set("X-Content-Type-Options", "nosniff");
    result.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    if (url.hostname.endsWith(".workers.dev")) result.headers.set("X-Robots-Tag", "noindex, nofollow");
    return result;
  },
};
