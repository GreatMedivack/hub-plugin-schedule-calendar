// Snapshot jobs -> calendar events. Pure functions: no page, no network (test/model.test.js). Words come from i18n.js.
import { strings } from "./i18n.js";

export { plural } from "./i18n.js";

const RUSSIAN = strings("ru", "ru");
const PAST_DAYS = 7;     // the hub serves finished jobs, the calendar shows the last week of them
const SOON = 120;        // about to fire by itself: no "run now"
const LABEL_MAX = 90;
const WHY = ["Почему эта дата:", "Why this date:"];   // job texts are read in both, whatever the page speaks

export function safeZone(tz) {
  try { if (tz) return new Intl.DateTimeFormat("en", { timeZone: tz }).resolvedOptions().timeZone; } catch { /* not a zone */ }
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const formats = new Map();
function parts(ts, tz) {
  let f = formats.get(tz);
  if (!f) formats.set(tz, f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }));
  return Object.fromEntries(f.formatToParts(new Date(ts * 1000)).map((p) => [p.type, p.value]));
}

export const dayKey = (ts, tz) => { const p = parts(ts, tz); return `${p.year}-${p.month}-${p.day}`; };
export const hhmm = (ts, tz) => { const p = parts(ts, tz); return `${p.hour}:${p.minute}`; };

// "DD.MM HH:MM" of the job's `when` (owner's zone, no year) -> epoch of the nearest such date
function fromWhen(when, now, tz) {
  const m = /(\d\d)\.(\d\d) (\d\d):(\d\d)/.exec(when || "");
  if (!m) return null;
  const [, d, mo, h, mi] = m.map(Number);
  const year = Number(dayKey(now, tz).slice(0, 4));
  const found = [year - 1, year, year + 1].map((y) => {
    const want = Date.UTC(y, mo - 1, d, h, mi) / 1000;
    const p = parts(want, tz);
    return want - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) / 1000 - want);
  });
  return found.sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0];
}

const oneLine = (text) => String(text || "").replace(/\s+/g, " ").trim();
const cut = (text) => (text.length > LABEL_MAX ? text.slice(0, LABEL_MAX).trimEnd() + "…" : text);

export const captionKey = (job) => `${job.id}@${Math.floor(job.created || 0)}`;

export function caption(job, captions) {
  const lines = String(job.prompt || "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines[0]?.startsWith("📅")) {
    const label = lines[0].slice("📅".length).trim();
    const why = WHY.find((w) => lines[1]?.startsWith(w));
    if (label) return { label, why: why ? lines[1].slice(why.length).trim() : "" };
  }
  const own = captions?.[captionKey(job)];
  if (own?.label) return { label: own.label, why: own.why || "" };
  const text = oneLine(job.prompt || job.command);
  return { label: cut((job.prompt && /^.*?[.!?](?=\s|$)/.exec(text)?.[0]) || text) || job.id, why: "" };
}

const ownerOf = (j) => (j.command ? j.session || (String(j.by || "").startsWith(":") ? "" : j.by || "") : j.session || "");

function frequency(j) {
  if (j.kind === "every" && j.every) return j.every < 86400 ? "often" : j.every === 86400 ? "daily" : "rare";
  const up = j.upcoming || [];
  if (up.length < 2) return "rare";
  const gap = Math.min(...up.slice(1).map((t, i) => t - up[i]));
  return gap < 86400 - 3600 ? "often" : gap <= 86400 + 3600 ? "daily" : "rare";
}

export function build(jobs, { now, tz, captions, time = hhmm }) {
  const byId = new Map();
  for (const j of jobs) {   // a live row wins over a finished one with the same id
    const old = byId.get(j.id);
    if (!old || live(j) || !live(old)) byId.set(j.id, j);
  }
  const events = [], repeating = [];
  for (const j of byId.values()) {
    if (j.wait || j.wait_gist) continue;   // `hub wait` checks are not events
    const base = { id: j.id, key: captionKey(j), session: ownerOf(j), command: j.command || "", check: !!j.check,
      prompt: j.prompt || "", job: j, ...caption(j, captions) };
    const add = (ts, state, more) => events.push({ ...base, ts, state, day: dayKey(ts, tz), time: time(ts, tz), ...more });
    if (!live(j)) {
      const ts = j.last_run || j.since;
      if (j.kind === "at" && ts && now - ts < PAST_DAYS * 86400) add(ts, j.state === "done" ? "fired" : "removed");
      continue;
    }
    const next = j.next || (j.kind === "at" ? fromWhen(j.when, now, tz) : j.upcoming?.[0]);
    if (j.kind !== "at") {
      if (next && j.until && dayKey(j.until, tz) === dayKey(next, tz)) add(next, "series", { until: time(j.until, tz) });
      else repeating.push({ ...base, freq: frequency(j), next: next || null, upcoming: j.upcoming || [], state: j.state, when: j.when || "" });
      continue;
    }
    if (!next) continue;
    if (j.state === "paused") add(next, "paused", { pausedWhy: j.paused_why || "" });
    else add(next, next < now - 60 ? "overdue" : "waiting");
  }
  events.sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id));
  return { events, repeating };
}

const live = (j) => j.state === "active" || j.state === "paused";

// Who the owner's message goes to. An executor of a mini-hub: the owner talks to the mini-hub, not to it.
export function recipient(job, sessions) {
  const find = (n) => sessions.find((s) => s.name === n);
  const owner = ownerOf(job);
  if (!owner || (job.command && !find(owner))) {
    const hub = sessions.find((s) => s.kind === "hub")?.name || "hub";
    return { to: hub, wake: false, via: "", gone: false, orphan: true };
  }
  const s = find(owner);
  if (!s) return { to: owner, wake: false, via: "", gone: true };   // the core passes it to whoever raised it, or the hub
  const lead = s.role === "executor" && find(s.raised_by);
  const to = lead && lead.minihub ? lead : s;
  return { to: to.name, wake: to.state === "asleep", via: to === s ? "" : s.name, gone: false };
}

export function actions(e, now) {
  if (e.state !== "waiting" && e.state !== "overdue") return [];
  if (e.command && !e.session) return ["ask"];
  return e.state === "waiting" && e.ts - now > SOON ? ["run", "move"] : ["move"];
}

const stamp = (e, T) => `${T.shortDate(e.day)}${T.shortDate(e.day).includes(".") ? " " : ", "}${e.time}`;

export function visibleText(kind, e, T = RUSSIAN) {
  return T.visible[kind](e.label, stamp(e, T));
}

const quoted = (s) => (/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(s) ? s : `'${String(s).replaceAll("'", "'\\''")}'`);

// One job, whole and verbatim: the agent reads it instead of its whole list (`hub schedule` has no «show one»).
// The core's state as JSON: no guessing where a job ends in the list; «None» is «no such job», a failed hub is an error.
export function readCommand(id) {
  return "hub status --json | python3 -X utf8 -c 'import json,sys; j=json.load(sys.stdin)[\"schedule\"].get(sys.argv[1]); "
    + "print(j and \"\\n\".join(f\"--- {k}\\n{v}\" for k,v in j.items() if v is not None))' " + quoted(id);
}

// appended to the owner's words when sent; the card shows it in full before that
export function serviceText(kind, e, T = RUSSIAN) {
  const S = T.service;
  const head = S.head(e.id, e.session, stamp(e, T));
  const read = S.read(readCommand(e.id));
  if (kind === "run") return `${head}\n${read} ${S.run(`hub schedule rm ${quoted(e.id)}`, e.session)} ${e.check ? `${S.check} ` : ""}${S.gate}`;
  if (kind === "move") return `${head}\n${read} ${S.move(e.session, e.command)} ${S.gate}`;
  return `${head} ${S.gate}`;
}

// the date field is still empty — in either language: the draft may have been typed before the language changed
export function noTerm(text, e, T = RUSSIAN) {
  const t = String(text || "").trim();
  return !t || /(Новый срок|New date):?$/i.test(t) || t === visibleText("move", e, T).trim();
}

// Today has both what is still coming and what is over: the latter goes apart. Other days are one list.
export function splitDay(events, day, today) {
  const over = (e) => day === today && (e.state === "fired" || e.state === "removed");
  return { shown: events.filter((e) => !over(e)), done: events.filter(over) };
}

export function monthGrid(year, month) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = Math.ceil((lead + days) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => new Date(Date.UTC(year, month - 1, 1 - lead + i)).toISOString().slice(0, 10));
}
