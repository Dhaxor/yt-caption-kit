// Local conversion of plain subtitle cues. Never interpret caption data as HTML.
export const maxBytes = 2 * 1024 * 1024;

const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", lrm: "\u200e", rlm: "\u200f" };

function decodeEntity(match, key) {
  if (key[0] !== "#") return Object.hasOwn(named, key) ? named[key] : match;
  const code = key[1] === "x" ? Number.parseInt(key.slice(2), 16) : Number(key.slice(1));
  if (!code || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) || code < 32) return match;
  return String.fromCodePoint(code);
}

function plainText(line) {
  return line
    .replace(/<v(?:\.[\w-]+)*[ \t]+([^<>]+)>/gi, "[$1] ")
    .replace(/<\/?(?:b|i|u|c|v|lang|ruby|rt|font)(?:[. \t][^<>]*)?>/gi, "")
    .replace(/<(?:(?:\d{2,}):)?\d{2}:\d{2}\.\d{3}>/g, "")
    .replace(/&(amp|lt|gt|quot|apos|nbsp|lrm|rlm|#\d{1,7}|#x[\da-fA-F]{1,6});/g, decodeEntity)
    .trim();
}

function timestamp(value, cue) {
  const match = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/.exec(value);
  if (!match) throw new Error(`Check the timestamps in caption ${cue}. Use 00:00:02,000 or 00:02.000.`);
  const ms = ((Number(match[1] || 0) * 60 + Number(match[2])) * 60 + Number(match[3])) * 1000 + Number(match[4]);
  if (!Number.isSafeInteger(ms)) throw new Error(`The time in caption ${cue} is too large.`);
  return ms;
}

export function parseCaptions(source) {
  if (source.length > maxBytes || new TextEncoder().encode(source).length > maxBytes) {
    throw new Error("Choose a subtitle file up to 2 MB.");
  }
  if (/[\0\ufffd]/.test(source)) throw new Error("Save the subtitles as UTF-8 text and try again.");
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!text) throw new Error("Choose an SRT or VTT file, paste timed captions, or try the example.");
  const blocks = text.split(/\n[ \t]*\n(?:[ \t]*\n)*/);
  if (/^WEBVTT(?:[ \t\n]|$)/.test(blocks[0])) {
    if (blocks[0].includes("-->")) throw new Error("Add a blank line between the WEBVTT header and the first caption.");
    blocks.shift();
  }
  const cues = [];
  for (const block of blocks) {
    const lines = block.split("\n");
    if (/^(?:NOTE(?:[ \t]|$)|(?:STYLE|REGION)[ \t]*$)/.test(lines[0])) continue;
    const number = cues.length + 1;
    const pos = lines[0].includes("-->") ? 0 : 1; // Skip an optional cue identifier.
    const range = /^(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+.*)?$/.exec(lines[pos]?.trim() ?? "");
    if (!range) throw new Error(`Add a start and end time to caption ${number}. Separate the times with -->.`);
    const start = timestamp(range[1], number);
    const end = timestamp(range[2], number);
    if (end <= start) throw new Error(`The end of caption ${number} must be later than its start.`);
    if (cues.length && start < cues[cues.length - 1].start) {
      throw new Error(`Caption ${number} is out of order. Check its start time.`);
    }
    const body = lines.slice(pos + 1);
    if (body.some((line) => line.includes("-->"))) {
      throw new Error(`Check the blank line after caption ${number}. Use &gt; for a literal arrow tip.`);
    }
    const caption = body.map(plainText).filter(Boolean).join("\n");
    if (!caption) throw new Error(`Add text below the time range in caption ${number}.`);
    cues.push({ start, end, text: caption });
  }
  if (!cues.length) throw new Error("No timed captions found. Try the example to check the format.");
  return cues;
}

function clock(ms, separator) {
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor(ms / 60000) % 60;
  const seconds = Math.floor(ms / 1000) % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, "0")).join(":")
    + separator + String(ms % 1000).padStart(3, "0");
}

export function formatCaptions(cues, format) {
  if (format === "txt") return cues.map((cue) => cue.text.replace(/\n/g, " ")).join("\n") + "\n";
  if (format !== "vtt" && format !== "srt") throw new Error("Choose TXT, SRT or WebVTT.");
  const isVtt = format === "vtt";
  const sep = isVtt ? "." : ",";
  const blocks = cues.map(({ start, end, text }, index) => {
    const safe = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return (isVtt ? "" : (index + 1) + "\n") + clock(start, sep) + " --> " + clock(end, sep) + "\n" + safe;
  });
  return (isVtt ? "WEBVTT\n\n" : "") + blocks.join("\n\n") + "\n";
}
