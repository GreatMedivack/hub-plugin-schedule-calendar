// Snapshot jobs -> calendar events. Pure functions: no page, no network (test/model.test.js).

const PAST_DAYS = 7;     // the hub serves finished jobs, the calendar shows the last week of them
const SOON = 120;        // about to fire by itself: no "run now"
const LABEL_MAX = 90;
const WHY = "Почему эта дата:";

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
    if (label) return { label, why: lines[1]?.startsWith(WHY) ? lines[1].slice(WHY.length).trim() : "" };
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

export function build(jobs, { now, tz, captions }) {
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
    const add = (ts, state, more) => events.push({ ...base, ts, state, day: dayKey(ts, tz), time: hhmm(ts, tz), ...more });
    if (!live(j)) {
      const ts = j.last_run || j.since;
      if (j.kind === "at" && ts && now - ts < PAST_DAYS * 86400) add(ts, j.state === "done" ? "fired" : "removed");
      continue;
    }
    const next = j.next || (j.kind === "at" ? fromWhen(j.when, now, tz) : j.upcoming?.[0]);
    if (j.kind !== "at") {
      if (next && j.until && dayKey(j.until, tz) === dayKey(next, tz)) add(next, "series", { until: hhmm(j.until, tz) });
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

const stamp = (e) => `${e.day.slice(8, 10)}.${e.day.slice(5, 7)} ${e.time}`;

export function visibleText(kind, e) {
  if (kind === "run") return `Выполни сейчас: ${e.label} (стояло на ${stamp(e)})`;
  if (kind === "move") return `Перенеси: ${e.label} (сейчас ${stamp(e)}). Новый срок: `;
  return `По команде расписания «${e.label}» (${stamp(e)}): `;
}

// appended to the owner's words when sent; the card shows it in full before that
export function serviceText(kind, e) {
  const session = e.session ? ` --session ${e.session}` : "";
  const head = `Служебное от календаря. Задание расписания \`${e.id}\`${e.session ? `, сессия \`${e.session}\`` : ""}, срок ${stamp(e)} по часам хаба.`;
  const gate = "Это нажатие в календаре не «да» на прод, деньги или необратимое: где нужно моё «да», спроси, как обычно.";
  if (kind === "run") return `${head} Сначала открой его: hub schedule list --all --full${session}. `
    + "Уже сработало или снято — второй раз не делай. Нельзя выполнять сейчас — расписание не трогай и объясни почему. "
    + `Можно — сними (hub schedule rm ${e.id}) и выполни; не довёл до конца — поставь обратно с теми же настройками. `
    + "Придёт позже ⏰ по этому заданию — не повторяй. "
    + (e.check ? "У задания есть предварительная проверка: сначала выполни её. " : "") + gate;
  if (kind === "move") return `${head} Открой его (hub schedule list --full${session}) и поставь заново с тем же --id:${session ? `${session},` : ""} `
    + `${e.command ? "команду (--command)" : "текст"} целиком и проверку (--check, --check-timeout), если есть, повтори без изменений, меняется только --at. `
    + "Дальше 30 дней планировщик не ставит: тогда поставь промежуточное напоминание. " + gate;
  return `${head} ${gate}`;
}

export function noTerm(text, e) {
  const t = String(text || "").trim();
  return !t || /Новый срок:?$/i.test(t) || t === visibleText("move", e).trim();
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

export function plural(n, one, few, many) {
  const d = n % 10, h = n % 100;
  if (d === 1 && h !== 11) return one;
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
}
