import { formatCaptions, maxBytes, parseCaptions } from "./subtitles.js";

const byId = (id) => document.getElementById(id);
const input = byId("input");
const picker = byId("file");
const output = byId("output");
const status = byId("status");
const error = byId("error");
const download = byId("download");
const copy = byId("copy");
const example = `1
00:00:02,000 --> 00:00:05,250
The camera faces the window.

2
00:00:05,500 --> 00:00:08,125
Move the lamp to the left
to soften the shadow.`;

let revision = 0;
let cues;
const choice = () => document.querySelector('input[name="format"]:checked').value;
function reset() {
  revision++;
  cues = undefined;
  error.textContent = "";
  input.removeAttribute("aria-invalid");
  status.textContent = "";
  output.value = "";
  download.disabled = copy.disabled = true;
  byId("sample").disabled = Boolean(input.value.trim());
}

function fail(message) {
  reset();
  error.textContent = message;
  input.setAttribute("aria-invalid", "true");
}

function render() {
  const format = choice();
  download.textContent = "Download " + format.toUpperCase();
  if (!cues) return;
  output.value = formatCaptions(cues, format);
  status.textContent = `${cues.length} ${cues.length === 1 ? "caption" : "captions"} converted to ${format.toUpperCase()}.`;
  download.disabled = copy.disabled = false;
}

function convert() {
  reset();
  try {
    cues = parseCaptions(input.value);
    render();
    const section = output.closest("section");
    if (section.getBoundingClientRect().top > window.innerHeight / 2) {
      section.scrollIntoView({ block: "start" });
    }
  } catch (err) {
    fail(err.message);
  }
}

input.addEventListener("input", () => {
  picker.value = "";
  reset();
});
byId("convert").addEventListener("click", convert);
byId("sample").addEventListener("click", () => {
  picker.value = "";
  input.value = example;
  convert();
});
byId("clear").addEventListener("click", () => {
  picker.value = "";
  input.value = "";
  reset();
  input.focus();
});
document.querySelectorAll('input[name="format"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    render();
    if (!cues && input.value.trim()) convert();
  });
});
picker.addEventListener("change", async () => {
  const file = picker.files[0];
  if (!file) return;
  reset();
  const pending = revision;
  if (!/\.(srt|vtt)$/i.test(file.name)) {
    picker.value = "";
    return fail("Choose a file ending in .srt or .vtt.");
  }
  if (file.size > maxBytes) {
    picker.value = "";
    return fail("Choose a subtitle file up to 2 MB.");
  }
  try {
    const text = await file.text();
    if (pending !== revision) return;
    input.value = text;
    convert();
  } catch {
    if (pending === revision) fail("This file could not be read. Try pasting the captions.");
  }
});
download.addEventListener("click", () => {
  if (!output.value) return;
  const format = choice();
  const type = { txt: "text/plain", srt: "application/x-subrip", vtt: "text/vtt" }[format];
  const url = URL.createObjectURL(new Blob([output.value], { type: type + ";charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `captions.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
});
copy.addEventListener("click", async () => {
  const pending = revision;
  try {
    await navigator.clipboard.writeText(output.value);
    if (pending === revision) status.textContent = "Copied to clipboard.";
  } catch {
    if (pending !== revision) return;
    output.focus();
    output.select();
    status.textContent = "Use your device’s Copy command on the selected text.";
  }
});

reset();
render();
