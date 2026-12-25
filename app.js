import { KEY, BASE } from "./config.js";
import { SignSpeak } from "./lib/signspeak.js";
import { Gate, readLink } from "./lib/gate.js";
import { openCamera, closeCamera, record } from "./lib/camera.js";
import { compare, dispute, findFacts, forSigning, keyword, lost, nextState, pack, receipt, splitSteps, unpack } from "./lib/facts.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
// The reader that checks both directions: the signed notice, and the reader's answer.
const READER = "iris.5.view";
const EXAMPLE = {
  title: "Water shutoff at 40 Elm Street",
  text: "The water will be off on Thursday, January 14 from 9 a.m. to 3 p.m.\nDo not run the washing machine that day.\nMove your car out of Lot B by 8 a.m.",
  words: { 1: "wash | laundry", 2: "lot b" },
  better: "Move your car out of Lot B before 8 in the morning.",
};
// For people without a camera. The right answers use other words. The others change one thing.
const RIGHT = [
  "On Thursday, January 14, we have no water from 9 in the morning to 3 in the afternoon.",
  "I will not use the washing machine that day.",
  "I will move my car out of Lot B before 8 in the morning.",
];
const SLIPS = [
  "The water will be off on Tuesday, January 14 from 9 a.m. to 3 p.m.",
  "I can use the washing machine that day.",
  "I will move my car out of Lot B before 8 at night.",
];

let api = null, steps = [], notice, at = 0, answer = null;

function say(text, bad = false, busy = false) {
  $("status").textContent = text;
  $("status").classList.toggle("bad", bad);
  $("status").classList.toggle("busy", busy);
}
const explain = (err) => {
  if (err.name === "NotAllowedError") return "The camera is blocked. Allow it in your browser, or try a sample answer.";
  if (err.name === "NotFoundError") return "No camera was found. Try a sample answer.";
  if (err.code === "invalid_api_key") return "Sign-Speak did not accept this key.";
  if (err.code === "quota_exceeded" || err.code === "insufficient_credits") return "This demo has used up its Sign-Speak credit.";
  return err.message || "Something went wrong. Please try again.";
};
function fail(err) {
  if (err.code === "invalid_api_key") { gate.forget(); keyProblem = "Sign-Speak did not accept that key."; return route(); }
  say(explain(err), true);
}

// ---- the gate: a publishable key and the person's consent come before any call ----
const gate = new Gate(sessionStorage, KEY);
const KEY_HELP = {
  secret: "That is a secret key. Signed For refuses secret keys. Please use a publishable key (it starts with s8k_pk_).",
  unknown: "That does not look like a Sign-Speak publishable key. It should start with s8k_pk_.",
};
// A judging link carries a key after "#k=". Keep it for this tab and take it out of the address bar at once.
const link = readLink(location.hash);
let keyProblem = "";
if (link.key) {
  history.replaceState(null, "", location.pathname + location.search + link.rest);
  keyProblem = KEY_HELP[gate.offer(link.key)] ?? "";
}
window.addEventListener("hashchange", () => location.reload());

function show(id) {
  for (const s of ["nokey", "consent", "write", "readit", "end"]) $(s).hidden = s !== id;
  scrollTo(0, 0);
  $(id).querySelector("h2").focus({ preventScroll: true });
}
function route() {
  if (!gate.key) { api = null; $("keyerror").textContent = keyProblem; return show("nokey"); }
  if (!gate.agreed) return show("consent");
  api = new SignSpeak({ key: gate.key, base: BASE, fetch: gate.guard((...a) => fetch(...a)) });
  const code = location.hash.match(/^#n=(.+)/)?.[1];
  if (!code) return show("write");
  try { notice = unpack(code); } catch { show("write"); return say("This link is broken. Ask the sender for a new one.", true); }
  $("lead").textContent = "Watch each step. Then sign it back in your own way.";
  show("readit");
  showStep();
}
$("keyform").onsubmit = (e) => {
  e.preventDefault();
  keyProblem = KEY_HELP[gate.offer($("key").value)] ?? "";
  $("key").value = "";
  route();
};
$("consentform").onsubmit = (e) => {
  e.preventDefault();
  if (!$("agree").checked) return;
  gate.agree();
  route();
};

// ---- clips ----
// Links to generated clips work for about an hour, so a clip is kept for this tab and used again until then.
const clips = JSON.parse(sessionStorage.getItem("signedfor-clips") ?? "{}");
const clipId = (text, avatar = "default-female") => `${avatar}|${text}`;
async function signed(text, avatar = "default-female") {
  const id = clipId(text, avatar);
  if (clips[id]?.until > Date.now()) return clips[id].url;
  const url = (await api.sign(forSigning(text), { avatar })).output.url;
  clips[id] = { url, until: Date.now() + 45 * 60000 };
  sessionStorage.setItem("signedfor-clips", JSON.stringify(clips));
  return url;
}
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
function player(url, label) {
  const v = el("video", { muted: true, playsInline: true, controls: true, loop: true, autoplay: !calm, preload: "auto" });
  v.setAttribute("aria-label", label);
  // Sign-Speak serves generated clips without a video content type, so say what they are.
  const source = el("source", { src: url });
  if (!url.startsWith("blob:")) source.type = "video/mp4";
  source.addEventListener("error", () => v.replaceWith(el("p", { textContent: "This clip did not load." })));
  v.append(source);
  return v;
}

// ---- sender ----
$("example").onclick = () => { $("title").value = EXAMPLE.title; $("notice").value = EXAMPLE.text; makeSteps(EXAMPLE.words); };
$("split").onclick = () => makeSteps();
function makeSteps(words = {}) {
  steps = splitSteps($("notice").value).slice(0, 20).map((text, i) => ({ text, facts: factsOf(text, words[i] ? [keyword(words[i])] : []) }));
  say(steps.length ? "" : "Write the notice first.", !steps.length);
  drawSteps();
}
const factsOf = (text, own) => [...findFacts(text), ...own];

function drawSteps() {
  $("send").hidden = !steps.length;
  $("steps").replaceChildren(...steps.map(drawStep));
}
const redraw = (s) => { const i = steps.indexOf(s); if (i >= 0) $("steps").children[i].replaceWith(drawStep(s, i)); };
function drawStep(s, i) {
  const li = el("li");
  const words = el("input", { value: s.text, maxLength: 500, ariaLabel: `Words of step ${i + 1}`, className: "words" });
  words.onchange = () => {
    const text = words.value.trim();
    if (!text || text === s.text) return;
    s.text = text;
    s.facts = factsOf(text, s.facts.filter((f) => f.kind === "word"));
    s.test = null;
    redraw(s);
  };
  words.onkeydown = (e) => { if (e.key === "Enter") { words.blur(); testStep(s); } };
  li.append(words);
  const tags = el("div", { className: "tags" });
  s.facts.forEach((f, k) => tags.append(el("span", { className: "fact" }, f.label,
    el("button", { textContent: "×", ariaLabel: `Remove ${f.label}`, onclick: () => { s.facts.splice(k, 1); s.test = null; redraw(s); } }))));
  const add = el("input", { placeholder: "Add key words: car | vehicle", ariaLabel: `Key words for step ${i + 1}`, className: "add" });
  add.onchange = () => { if (add.value.trim()) { s.facts.push(keyword(add.value)); s.test = null; redraw(s); } };
  tags.append(add);
  li.append(tags);
  if (!s.facts.length) li.append(el("p", { className: "small", textContent: "Nothing to check here yet. Any answer will pass." }));
  if (s.test) li.append(drawTest(s));
  return li;
}
function drawTest(s) {
  const t = s.test;
  if (t.busy) return el("p", { className: "test wait", textContent: t.busy });
  if (t.error) return el("p", { className: "test lost", textContent: t.error });
  const gone = lost(t.results);
  const text = el("div", {},
    el("p", { className: "verdict", textContent: gone.length ? `✗ Lost in the signed version: ${gone.join("; ")}` : "✓ Every fact came through in the signed version" }),
    el("p", { textContent: `IRIS 5 read the avatar as: “${t.text}”` }));
  if (gone.length) {
    text.append(el("p", { className: "small", textContent: "Change the words of this step above and press Enter. Press Enter without a change to have the same words signed again." }));
    if (s.text === splitSteps(EXAMPLE.text)[2]) text.append(el("p", { className: "small", textContent: `For this example, try: ${EXAMPLE.better}` }));
  }
  return el("div", { className: `test ${gone.length ? "lost" : "kept"}` }, player(t.url, "This step, signed by an avatar"), text);
}
// The avatar's signing is generated, so it can lose a fact too. Sign the step, read it back with no hint,
// and hold it to the same facts the reader will be held to.
async function testStep(s) {
  // The same words can be signed differently next time. After a loss, make a new clip instead of reading the same one again.
  if (s.test?.results && lost(s.test.results).length) delete clips[clipId(s.text)];
  const mine = (s.test = { busy: "An avatar is signing this step…" });
  redraw(s);
  try {
    const url = await signed(s.text);
    if (s.test !== mine) return;
    mine.busy = "IRIS 5 is reading the signing…"; redraw(s);
    const { text } = await api.readSigning(url, { model: READER });
    if (s.test !== mine) return;
    s.test = { url, text, results: compare(s.facts, text ?? "") };
  } catch (err) {
    if (err.code === "invalid_api_key") return fail(err);
    if (s.test === mine) s.test = { error: `This step was not tested. ${explain(err)}` };
  }
  redraw(s);
  if (steps.every((x) => x.test?.results)) {
    const bad = steps.filter((x) => lost(x.test.results).length).length;
    say(bad ? `${bad} of ${steps.length} steps lost a fact when signed. Reword before you send.` : "Every fact came through in the signed version. The notice is ready to send.");
  }
}
$("test").onclick = async () => {
  $("test").disabled = true;
  say("Testing each step. This takes about half a minute.", false, true);
  try { await Promise.all(steps.map(testStep)); } finally { $("test").disabled = false; $("status").classList.remove("busy"); }
};
const readerLink = () => `${location.href.split("#")[0]}#n=${pack({ title: $("title").value.trim() || "Notice", steps: steps.map(({ text, facts }) => ({ text, facts })) })}`;
$("link").onclick = async () => { try { await navigator.clipboard.writeText(readerLink()); say("Copied."); } catch { prompt("Copy this link", readerLink()); } };
$("open").onclick = () => { location.href = readerLink(); };

// ---- reader ----
const isExample = () => notice.title === EXAMPLE.title && notice.steps.length === RIGHT.length;
async function showStep() {
  const step = notice.steps[at];
  $("progress").textContent = `Step ${at + 1} of ${notice.steps.length}`;
  $("rtitle").textContent = notice.title;
  $("steptext").textContent = step.text;
  $("back").textContent = ""; $("facts").replaceChildren();
  $("next").hidden = $("dispute").hidden = true;
  $("rec").hidden = $("person").hidden = $("nocam").hidden = false;
  $("slip").hidden = !isExample();
  showAnswer(null);
  $("noticeclip").replaceChildren(el("p", { textContent: "Getting the signed version…" }));
  $("rtitle").focus({ preventScroll: true });
  try {
    const url = await signed(step.text);
    if (at < notice.steps.length && step.text === notice.steps[at].text) $("noticeclip").replaceChildren(player(url, "The notice, signed by an avatar"));
  } catch (err) {
    if (err.code === "invalid_api_key") return fail(err);
    $("noticeclip").replaceChildren(el("p", { textContent: "The signed version did not load. You can ask for a person." }));
    say(explain(err), true);
  }
}
// What the person signed stays in view while it is read, so they can judge the reading.
function showAnswer(url, sample = false) {
  $("answer").querySelector("video:not(#cam)")?.remove();
  $("idle").hidden = Boolean(url);
  $("answercap").textContent = sample ? "Sample answer (second avatar)" : "You sign it back";
  if (url) $("answer").prepend(player(url, sample ? "Sample answer" : "Your answer"));
}
const busy = (on) => ["rec", "good", "slip", "person", "dispute"].forEach((id) => { $(id).disabled = on; });

async function capture() {
  showAnswer(null); $("idle").hidden = true; $("cam").hidden = false;
  $("answer").classList.add("mirror");
  try {
    const stream = await openCamera($("cam"));
    for (const n of ["3", "2", "1"]) { $("count").textContent = n; await new Promise((r) => setTimeout(r, 800)); }
    $("count").textContent = ""; $("light").hidden = false;
    const rec = record(stream, { maxMs: 40000 });
    $("rec").textContent = "Done signing"; $("rec").onclick = rec.stop; $("rec").disabled = false; $("rec").focus({ preventScroll: true });
    return await rec.done;
  } finally {
    $("light").hidden = true; $("count").textContent = "";
    $("rec").textContent = "Sign it back"; $("rec").onclick = startCamera; $("rec").disabled = true;
    closeCamera($("cam")); $("cam").hidden = true; $("idle").hidden = false;
  }
}
async function startCamera() {
  let file;
  busy(true); $("dispute").hidden = true;
  try {
    say("Look at the camera. Recording starts after the count.");
    const blob = await capture();
    showAnswer(URL.createObjectURL(blob));
    say("Sending your video.", false, true);
    file = await api.upload(blob);
    await check(file.id);
  } catch (err) { fail(err); } finally {
    busy(false);
    if (file) api.deleteFile(file.id).catch(() => {});
  }
}
$("rec").onclick = startCamera;
async function sample(text) {
  busy(true); $("dispute").hidden = true;
  try {
    say("A second avatar is signing a sample answer. This takes about 15 seconds.", false, true);
    const url = await signed(text, "default-male");
    showAnswer(url, true);
    await check(url, `The sample signer meant: “${text}” `);
  } catch (err) { fail(err); } finally { busy(false); }
}
$("good").onclick = () => sample(isExample() ? RIGHT[at] : notice.steps[at].text);
$("slip").onclick = () => sample(SLIPS[at]);

async function check(source, note = "") {
  say("IRIS 5 is reading the answer.", false, true);
  // The notice is not passed as a hint. A hint could lead the model to "see" the right answer.
  const got = await api.readSigning(source, { model: READER });
  if (!got.text?.trim()) { say("No signing was found. This try does not count.", true); return; }
  answer = got;
  $("back").textContent = `${note}We understood: “${got.text}”`;
  const step = (notice.steps[at] = nextState(notice.steps[at], compare(notice.steps[at].facts, got.text)));
  $("facts").replaceChildren(...step.results.map((r) => el("li", { className: r.result,
    textContent: r.result === "same" ? `✓ ${r.label}` : r.result === "different" ? `✗ ${r.label}. We understood: ${r.said.replace(/^[a-z]/, (c) => c.toUpperCase())}` : `✗ Not there yet: ${r.label}` })));
  $("dispute").hidden = step.state === "clear" || note !== "";
  if (step.state === "again") { say("Some of this did not come through. Watch the notice again and sign it once more."); return; }
  settle(step.state === "clear" ? "This step came through." : "The notice did not explain this well enough. A person will follow up.");
}
function settle(text) {
  say(text);
  $("rec").hidden = $("person").hidden = $("nocam").hidden = true;
  $("next").hidden = false;
  $("next").textContent = at + 1 < notice.steps.length ? "Next step" : "See what came through";
  $("next").focus({ preventScroll: true });
}
// A misreading is the software's mistake. It does not use up one of the reader's tries, and Sign-Speak is told.
$("dispute").onclick = () => {
  notice.steps[at] = dispute(notice.steps[at]);
  for (const s of answer?.segments ?? []) api.feedback(s.id, "bad").catch(() => {});
  $("back").textContent = ""; $("facts").replaceChildren();
  $("dispute").hidden = $("next").hidden = true;
  $("rec").hidden = $("person").hidden = $("nocam").hidden = false;
  say("Sorry about that. This try does not count. Sign it again, or ask for a person.");
  $("rec").focus({ preventScroll: true });
};
$("person").onclick = () => { notice.steps[at].state = "person"; $("dispute").hidden = true; settle("This step will be marked for a person who signs."); };
$("next").onclick = () => {
  say("");
  if (++at < notice.steps.length) return showStep();
  $("receipt").textContent = receipt(notice.title, notice.steps);
  show("end");
};
$("share").onclick = async () => {
  const text = $("receipt").textContent;
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); say("Copied. Paste it in a message to the sender."); }
  } catch (err) { if (err.name !== "AbortError") say("Sharing did not work here. Select the text and copy it.", true); }
};
$("again").onclick = () => { history.replaceState(null, "", location.pathname + location.search); location.reload(); };
route();
