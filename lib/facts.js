// A notice is split into steps. Each step has facts the reader must be able to give back.

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const ORDINALS = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30 };

// One spelling for every way a date, time or number can be written.
export function tidy(text) {
  let t = " " + text.toLowerCase().replace(/[’‘]/g, "'").replace(/\$\s?(\d)/g, "$1") + " ";
  t = t.replace(/\b([ap])\.\s?m\.?/g, "$1m").replace(/n't\b/g, " not").replace(/\bcannot\b/g, "can not").replace(/\bca not\b/g, "can not").replace(/\bwo not\b/g, "will not");
  t = t.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -]([a-z]+)\b/g, (m, a, b) => {
    const n = ONES.indexOf(b) > 0 && ONES.indexOf(b) < 10 ? ONES.indexOf(b) : ORDINALS[b] < 10 ? ORDINALS[b] : 0;
    return n ? String(TENS.indexOf(a) * 10 + n) : m;
  });
  t = t.replace(/\b[a-z]+\b/g, (w) => {
    if (ONES.includes(w)) return String(ONES.indexOf(w));
    if (TENS.indexOf(w) > 1) return String(TENS.indexOf(w) * 10);
    if (w !== "second" && w in ORDINALS) return String(ORDINALS[w]);
    const m = MONTHS.findIndex((x) => x.slice(0, 3) === w || (w === "sept" && x === "september"));
    if (m >= 0 && w !== "mar" && w !== "may") return MONTHS[m];
    const d = DAYS.findIndex((x) => x.slice(0, 3) === w || (["tues", "thur", "thurs"].includes(w) && x.startsWith(w)));
    return d >= 0 && !["sun", "sat"].includes(w) ? DAYS[d] : w;
  });
  return t
    .replace(/(\d)(st|nd|rd|th)\b/g, "$1")
    .replace(/\bhalf past (\d{1,2})\b/g, "$1:30")
    .replace(/\bquarter past (\d{1,2})\b/g, "$1:15")
    .replace(/\bnoon\b/g, "12:00 pm").replace(/\bmidnight\b/g, "12:00 am")
    .replace(/\b(\d{1,2}):?(\d{2})?\s?(am|pm)\b/g, (m, h, mm, ap) => `${Number(h)}:${mm ?? "00"} ${ap}`)
    .replace(/\b(\d{1,2}) o'clock\b/g, "$1:00")
    .replace(/\b(\d{1,2}(?::\d{2})?) in the morning\b/g, (m, h) => `${h.includes(":") ? h : h + ":00"} am`)
    .replace(/\b(\d{1,2}(?::\d{2})?) (?:in the (?:afternoon|evening)|at night|tonight|this (?:afternoon|evening))\b/g, (m, h) => `${h.includes(":") ? h : h + ":00"} pm`)
    .replace(/[^a-z0-9:.' ]+/g, " ").replace(/\.(?!\d)/g, " ").replace(/\s+/g, " ");
}

const RX = {
  day: new RegExp(`\\b(${DAYS.join("|")})\\b`, "g"),
  date: new RegExp(`\\b(${MONTHS.join("|")}) (\\d{1,2})\\b`, "g"),
  time: /\b(\d{1,2}:\d{2})(?: (am|pm))?\b/g,
  not: /\b(not|never|no|without|avoid)\b/,
  number: /(?<![:.\d])\b\d+(?:\.\d+)?\b(?!:)/g,
};

// Returns [{ kind, want, label }]. A sender can delete any of these or add key words of their own.
export function findFacts(step) {
  const t = tidy(step);
  const facts = [];
  const add = (kind, want, label) => facts.some((f) => f.kind === kind && f.want === want) || facts.push({ kind, want, label });
  for (const m of t.matchAll(RX.day)) add("day", m[1], `Day: ${m[1][0].toUpperCase()}${m[1].slice(1)}`);
  for (const m of t.matchAll(RX.date)) add("date", `${m[1]} ${m[2]}`, `Date: ${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}`);
  for (const m of t.matchAll(RX.time)) add("time", m[1] + (m[2] ? " " + m[2] : ""), `Time: ${m[1]}${m[2] ? " " + m[2] : ""}`);
  if (RX.not.test(t)) add("not", "not", "“Do not”");
  const rest = t.replace(RX.date, " ").replace(RX.time, " ");
  for (const m of rest.matchAll(RX.number)) add("number", m[0], `Number: ${m[0]}`);
  return facts;
}

export const keyword = (words) => {
  const list = words.split("|").map((w) => w.trim()).filter(Boolean);
  return { kind: "word", want: list.join("|"), label: `Says: ${list.join(" or ")}` };
};

// The dots in "9 a.m." and "Dr. Kim" do not end a sentence, and they have to stay in the words that are signed.
export function splitSteps(notice) {
  const DOT = "\u0001";
  return notice
    .replace(/\r/g, "").split(/\n+/)
    .flatMap((line) => line
      .replace(/\b([APap])\.([Mm])\.(?=\s+[A-Z])/g, `$1${DOT}$2.`).replace(/\b([APap])\.([Mm])\./g, `$1${DOT}$2${DOT}`)
      .replace(/\b(Mr|Mrs|Ms|Dr|St|Apt|No)\.(?=\s)/g, `$1${DOT}`).split(/(?<=[.!?])\s+/))
    .map((s) => s.replaceAll(DOT, ".").trim()).filter((s) => /[a-z0-9]/i.test(s));
}
// The avatar signs "9 a.m. to 3 p.m." clearly but not "9 am to 3 pm": in our tests IRIS 5 read the first back right 4 times out of 4, the second 0 out of 4.
export const forSigning = (text) => text.replace(/(\d)\s?([ap])\.?m\b\.?/gi, (m, n, ap) => `${n} ${ap.toLowerCase()}.m.`);
const others = { day: RX.day, date: RX.date, time: RX.time };

// "back" is what the reader signed, in English. Result per fact: "same", "different" or "missing".
export function compare(facts, back) {
  const t = tidy(back);
  return facts.map((f) => {
    if (f.kind === "not") return { ...f, result: RX.not.test(t) ? "same" : "missing" };
    if (f.kind === "word") {
      // "wash" may match "washing", but a short last word has to match whole: "lot b" is not "lot by".
      const hit = f.want.split("|").map((w) => tidy(w).trim()).some((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${w.split(" ").at(-1).length <= 3 ? "s?\\b" : ""}`).test(t));
      return { ...f, result: hit ? "same" : "missing" };
    }
    if (f.kind === "number") {
      const rest = t.replace(RX.date, " ").replace(RX.time, " ");
      return { ...f, result: [...rest.matchAll(RX.number)].some((m) => Number(m[0]) === Number(f.want)) ? "same" : "missing" };
    }
    const said = [...t.matchAll(others[f.kind])].map((m) => (f.kind === "day" ? m[1] : f.kind === "date" ? `${m[1]} ${m[2]}` : m[1] + (m[2] ? " " + m[2] : "")));
    const near = (x) => x === f.want || (f.kind === "time" && x.split(" ")[0] === f.want.split(" ")[0] && (!x.includes(" ") || !f.want.includes(" ")));
    if (said.some(near)) return { ...f, result: "same" };
    // A time that belongs to another fact of the same step is not a wrong answer for this one.
    const stray = said.filter((x) => !facts.some((g) => g.kind === f.kind && g.want === x));
    // "9" with no "am" or "o'clock" still counts for 9:00.
    if (f.kind === "time" && !said.length) {
      const h = f.want.split(":")[0];
      if (f.want.includes(":00") && new RegExp(`\\b(at|by|before|after|from|to|until|till) ${h}\\b`).test(t)) return { ...f, result: "same" };
    }
    return stray.length ? { ...f, result: "different", said: stray[0] } : { ...f, result: "missing" };
  });
}

// The labels of the facts that did not survive.
export const lost = (results) => results.filter((r) => r.result !== "same").map((r) => (r.result === "different" ? `${r.label} (read as ${r.said})` : r.label));

export const MAX_TRIES = 2;
export function nextState(step, results) {
  const tries = (step.tries ?? 0) + 1;
  const clear = results.every((r) => r.result === "same");
  return { ...step, tries, results, state: clear ? "clear" : tries >= MAX_TRIES ? "person" : "again" };
}

// The reader says the software misread them: give the try back.
export function dispute(step) {
  const { results, state, ...rest } = step;
  return { ...rest, tries: Math.max(0, (step.tries ?? 0) - 1) };
}

export function receipt(title, steps) {
  const mark = { clear: "Signed back", person: "Needs a person" };
  const lines = steps.map((s, i) => {
    const open = (s.results ?? []).filter((r) => r.result !== "same").map((r) => r.label);
    return `${i + 1}. ${mark[s.state] ?? "Not finished"}: ${s.text}${s.state === "person" && open.length ? ` [did not come through: ${open.join("; ")}]` : ""}`;
  });
  const need = steps.filter((s) => s.state !== "clear").length;
  return `${title}\n${need ? `${need} of ${steps.length} steps need a person who signs.` : `All ${steps.length} steps were signed back.`}\n\n${lines.join("\n")}`;
}

// The notice travels inside the link, after the #, so no server ever stores it.
export function pack(notice) {
  const bytes = new TextEncoder().encode(JSON.stringify(notice));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unpack(code) {
  const raw = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  const n = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
  if (typeof n?.title !== "string" || !Array.isArray(n.steps) || !n.steps.length || n.steps.length > 20) throw new Error("This link is not a notice.");
  return {
    title: n.title.slice(0, 120),
    steps: n.steps.map((s) => ({
      text: String(s.text).slice(0, 500),
      facts: (Array.isArray(s.facts) ? s.facts : []).slice(0, 10).map((f) => ({ kind: String(f.kind), want: String(f.want).slice(0, 100), label: String(f.label).slice(0, 120) }))
        .filter((f) => ["day", "date", "time", "not", "number", "word"].includes(f.kind)),
    })),
  };
}
