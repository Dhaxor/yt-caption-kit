import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const origin = "https://getyttranscripts.com";
const guides = [
  {
    slug: "youtube-transcript-to-srt",
    title: "Download YouTube Transcripts as SRT",
    description: "Get available YouTube captions in SRT format, learn how timestamps work and check the file before importing it into a video editor.",
    intro: "SRT is a subtitle format that pairs each caption with a start and end time. Use it when your editor or player accepts a separate subtitle file.",
    steps: ["Copy the URL of a YouTube video with available captions.", "Paste it into the transcript downloader and select Fetch Transcript.", "Choose an available language, open Download and select SRT.", "Import the file into your editor and check the timing against the matching video."],
    heading: "Check the timing before publishing",
    detail: "An SRT cue has a number, a time range and the caption text. The example below starts at two seconds. If you trimmed the beginning of the video, shift the captions by the same amount in your editor.",
    example: "1\n00:00:02,000 --> 00:00:04,500\nWelcome to the workshop.",
    note: "Automatic captions can miss names, punctuation and speaker changes. Review the text and timing before publishing, and only reuse captions when you have permission."
  },
  {
    slug: "youtube-transcript-to-text",
    title: "Copy a YouTube Transcript as Plain Text",
    description: "Download available YouTube captions as a TXT transcript for notes and research, with tips for checking wording and timestamps.",
    intro: "Plain text is useful for notes, searching and drafting. It contains the caption words without the subtitle timing syntax used by SRT or WebVTT.",
    steps: ["Copy a YouTube video URL and paste it into the downloader.", "Select Fetch Transcript and choose the language you need.", "Open Download and select Text to save a TXT file.", "Open the file in a text editor. Use the on-page transcript search to locate passages you want to verify."],
    heading: "When you need a timestamp",
    detail: "A TXT export is convenient for reading, but it does not preserve the cue timing. Keep an SRT or WebVTT copy if you need to find a passage again in the video. Check quotations against the original audio.",
    example: "Welcome to the workshop.\nToday we will outline the project.",
    note: "The tool retrieves available caption tracks. It cannot produce a transcript when a video has no accessible captions. Check names and technical terms against the recording."
  },
  {
    slug: "youtube-transcript-to-webvtt",
    title: "Download YouTube Captions as WebVTT",
    description: "Export available YouTube captions as WebVTT for web video, see a cue example and learn how to validate the caption file.",
    intro: "WebVTT is a timed text format commonly used with HTML video tracks. A .vtt file starts with a WEBVTT header and contains caption cues.",
    steps: ["Paste a YouTube URL into the downloader and select Fetch Transcript.", "Choose an available caption language.", "Open Download and select WebVTT.", "Load the .vtt file alongside your video and check that the captions appear at the right times."],
    heading: "Read a WebVTT cue",
    detail: "WebVTT time values use a period before milliseconds. Keep a blank line after the header and between cues. The example below is a single caption.",
    example: "WEBVTT\n\n00:00:02.000 --> 00:00:04.500\nWelcome to the workshop.",
    note: "Use captions that match the exact video edit. If a browser cannot load the track, check the file path, server content type and whether cross-origin requests are permitted."
  }
];
const escape = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const links = current => guides.filter(g => g !== current).map(g => `<li><a href="/guides/${g.slug}">${escape(g.title)}</a></li>`).join("");
mkdirSync(path.join(root, "guides"), { recursive: true });
for (const g of guides) {
  const url = `${origin}/guides/${g.slug}`;
  const html = `<!doctype html>
<html lang="en" data-theme="dark"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(g.title)} | Get YT Transcripts</title>
<meta name="description" content="${escape(g.description)}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${escape(g.title)}">
<meta property="og:description" content="${escape(g.description)}">
<meta property="og:url" content="${url}">
<meta property="og:type" content="article">
<link rel="stylesheet" href="/css/style.css">
<link rel="stylesheet" href="/css/guides.css">
</head><body><main class="guide">
<nav aria-label="Breadcrumb"><a href="/">Get YT Transcripts</a> / Format guide</nav>
<h1>${escape(g.title)}</h1><p class="lead">${escape(g.intro)}</p>
<p><a class="guide-cta" href="/#search">Open transcript downloader</a></p>
<p>Already have an SRT or VTT file? <a href="/tools/subtitle-converter">Convert subtitles to text, SRT or WebVTT</a> on your device.</p>
<h2>Steps</h2><ol>${g.steps.map(s => `<li>${escape(s)}</li>`).join("")}</ol>
<h2>${escape(g.heading)}</h2><p>${escape(g.detail)}</p><pre><code>${escape(g.example)}</code></pre>
<h2>Before you use the file</h2><p>${escape(g.note)}</p>
<h2>More format guides</h2><ul>${links(g)}</ul>
</main></body></html>`;
  writeFileSync(path.join(root, "guides", g.slug + ".html"), html + "\n");
}
const urls = [origin + "/", origin + "/tools/subtitle-converter", ...guides.map(g => `${origin}/guides/${g.slug}`)];
writeFileSync(path.join(root, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `  <url><loc>${url}</loc></url>`).join("\n")}
</urlset>\n`);
