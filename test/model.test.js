import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../web/model.js";

const TZ = "Europe/Moscow";   // UTC+3
const at = (iso) => Date.parse(iso + "+03:00") / 1000;
const NOW = at("2026-12-29T12:00:00");

const job = (o) => ({ id: "j1", session: "web", by: "web", state: "active", kind: "at", prompt: "Check the build. Then report.",
  runs: 0, created: 1000.5, since: 1000, last_run: null, next: at("2026-12-30T07:20:00"), upcoming: [], until: null,
  command: null, check: null, wait: null, paused_why: null, when: "Однократно 30.12 07:20", ...o });
const sessions = [
  { name: "hub", kind: "hub", state: "idle", role: "worker" },
  { name: "web", state: "idle", role: "agent" },
  { name: "lead", state: "asleep", role: "agent", minihub: true },
  { name: "kid", state: "asleep", role: "executor", raised_by: "lead" },
  { name: "solo", state: "asleep", retired: true, role: "executor", raised_by: "web" },
];
const build = (jobs, o = {}) => M.build(jobs, { now: NOW, tz: TZ, captions: {}, ...o });

test("day and time follow the owner's zone, not the machine's", () => {
  const ts = at("2026-12-30T00:30:00");
  assert.equal(M.dayKey(ts, TZ), "2026-12-30");
  assert.equal(M.hhmm(ts, TZ), "00:30");
  assert.equal(M.dayKey(ts, "America/New_York"), "2026-12-29");
  assert.equal(M.safeZone("No/Such"), Intl.DateTimeFormat().resolvedOptions().timeZone);
});

test("a one-time job is an event of its day", () => {
  const [e] = build([job({})]).events;
  assert.deepEqual([e.day, e.time, e.state, e.label, e.why, e.session], ["2026-12-30", "07:20", "waiting", "Check the build.", "", "web"]);
});

test("caption: the 📅 lines of the job, then the file by id and creation time, then the first sentence", () => {
  const prompt = "📅 Проверить сборку\nПочему эта дата: сутки после выката\nдальше технический текст";
  const captions = { "j1@1000": { label: "Из файла", why: "из файла" } };
  assert.deepEqual(M.caption(job({ prompt }), captions), { label: "Проверить сборку", why: "сутки после выката" });
  assert.deepEqual(M.caption(job({}), captions), { label: "Из файла", why: "из файла" });
  assert.deepEqual(M.caption(job({ created: 2000 }), captions), { label: "Check the build.", why: "" });
  assert.deepEqual(M.caption(job({ prompt: "📅 Только подпись\nx" }), {}), { label: "Только подпись", why: "" });
  assert.equal(M.caption(job({ prompt: "x".repeat(300) }), {}).label.length, 91);
  assert.equal(M.caption(job({ prompt: "", command: "bin/run --all" }), {}).label, "bin/run --all");
});

test("wait checks and repeating jobs are not events; a series within one day is", () => {
  const r = build([
    job({ id: "w", wait: "a reply" }),
    job({ id: "g", wait_gist: "a reply" }),
    job({ id: "e", kind: "every", every: 3600, next: NOW + 600, upcoming: [NOW + 600, NOW + 4200], until: null }),
    job({ id: "d", kind: "cron", next: NOW + 600, upcoming: [NOW + 600, NOW + 87000], until: NOW + 20 * 86400 }),
    job({ id: "m", kind: "cron", next: NOW + 600, upcoming: [NOW + 600, NOW + 600 + 7 * 86400], until: NOW + 20 * 86400 }),
    job({ id: "s", kind: "cron", next: at("2026-12-29T16:00:00"), upcoming: [at("2026-12-29T16:00:00")], until: at("2026-12-29T17:00:00") }),
  ]);
  assert.deepEqual(r.events.map((e) => [e.id, e.state]), [["s", "series"]]);
  assert.deepEqual(r.repeating.map((e) => [e.id, e.freq]), [["e", "often"], ["d", "daily"], ["m", "rare"]]);
});

test("paused, overdue, fired and removed jobs", () => {
  const r = build([
    job({ id: "p", state: "paused", next: null, paused_why: "limit" }),
    job({ id: "o", next: NOW - 3600 }),
    job({ id: "f", state: "done", next: null, last_run: at("2026-12-28T10:00:00"), since: at("2026-12-28T10:00:01") }),
    job({ id: "r", state: "removed", next: null, since: at("2026-12-27T09:00:00") }),
    job({ id: "old", state: "done", next: null, since: NOW - 8 * 86400, last_run: NOW - 8 * 86400 }),
  ]);
  const by = Object.fromEntries(r.events.map((e) => [e.id, e]));
  assert.deepEqual([by.p.state, by.p.day, by.p.time, by.p.pausedWhy], ["paused", "2026-12-30", "07:20", "limit"]);
  assert.equal(by.o.state, "overdue");
  assert.deepEqual([by.f.state, by.f.day, by.f.time], ["fired", "2026-12-28", "10:00"]);
  assert.equal(by.r.state, "removed");
  assert.equal(by.old, undefined);
});

test("a live job wins over its finished copy and lists do not double", () => {
  const live = job({}), dead = job({ state: "removed", next: null, since: NOW - 60 });
  assert.deepEqual(build([dead, live, live]).events.map((e) => e.state), ["waiting"]);
});

test("a date in another year is read from `when`", () => {
  const [e] = build([job({ state: "paused", next: null, when: "Однократно 02.01 09:00" })]).events;
  assert.equal(e.day, "2027-01-02");
});

test("who gets the message", () => {
  const r = (session, o) => M.recipient(job({ session, ...o }), sessions);
  assert.deepEqual(r("web"), { to: "web", wake: false, via: "", gone: false });
  assert.deepEqual(r("kid"), { to: "lead", wake: true, via: "kid", gone: false });
  assert.deepEqual(r("solo"), { to: "solo", wake: true, via: "", gone: false });
  assert.deepEqual(r("nobody"), { to: "nobody", wake: false, via: "", gone: true });
  assert.deepEqual(r("", { command: "run", by: ":owner" }), { to: "hub", wake: false, via: "", gone: false, orphan: true });
  assert.deepEqual(r("", { command: "run", by: "web" }), { to: "web", wake: false, via: "", gone: false });
});

test("what the owner sees is short, the service part carries the commands", () => {
  const [e] = build([job({ check: "test -f x" })]).events;
  assert.equal(M.visibleText("run", e), "Выполни сейчас: Check the build. (стояло на 30.12 07:20)");
  assert.equal(M.visibleText("move", e), "Перенеси: Check the build. (сейчас 30.12 07:20). Новый срок: ");
  const run = M.serviceText("run", e), move = M.serviceText("move", e);
  for (const part of ["`j1`", "hub schedule list --all --full --session web", "hub schedule rm j1", "второй раз не делай", "не «да» на прод", "предварительная проверка"])
    assert.ok(run.includes(part), part);
  for (const part of ["hub schedule list --full --session web", "--session web", "--check-timeout", "только --at", "30 дней", "не «да» на прод"])
    assert.ok(move.includes(part), part);
  assert.ok(!move.includes("hub schedule rm"));
});

test("the service part of a command job repeats --command, not the text", () => {
  const [e] = build([job({ command: "bin/x", session: "", by: "web" })]).events;
  assert.ok(M.serviceText("move", e).includes("--command"));
});

test("an empty new date is not sent", () => {
  const [e] = build([job({})]).events;
  const t = M.visibleText("move", e);
  assert.ok(M.noTerm(t, e));
  assert.ok(M.noTerm(t.trim() + "   ", e));
  assert.ok(M.noTerm("", e));
  assert.ok(M.noTerm("Перенеси это куда-нибудь. Новый срок:", e));
  assert.ok(!M.noTerm(t + "пятница 10:00", e));
  assert.ok(!M.noTerm("перенеси на пятницу", e));
});

test("run is offered only when it is not about to fire by itself", () => {
  const [soon] = build([job({ next: NOW + 90 })]).events;
  const [later] = build([job({ next: NOW + 600 })]).events;
  assert.deepEqual([M.actions(soon, NOW), M.actions(later, NOW)], [["move"], ["run", "move"]]);
  const by = (o) => M.actions(build([job(o)]).events[0], NOW);
  assert.deepEqual(by({ state: "paused", next: null }), []);
  assert.deepEqual(by({ state: "done", next: null, since: NOW - 60 }), []);
  assert.deepEqual(by({ next: NOW - 3600 }), ["move"]);
  assert.deepEqual(by({ command: "x", session: "", by: ":owner" }), ["ask"]);
});

test("the month grid starts on Monday and includes the neighbours' days", () => {
  const g = M.monthGrid(2026, 12);
  assert.equal(g[0], "2026-11-30");
  assert.equal(g.at(-1), "2027-01-03");
  assert.equal(g.length, 35);
  assert.equal(M.monthGrid(2027, 2).length, 28);
});

test("today: what is still coming stands first, what fired or was removed goes apart", () => {
  const events = [{ id: "a", state: "removed" }, { id: "b", state: "waiting" }, { id: "c", state: "fired" },
    { id: "d", state: "overdue" }, { id: "e", state: "paused" }, { id: "f", state: "series" }];
  const today = M.splitDay(events, "2026-12-29", "2026-12-29");
  assert.deepEqual(today.shown.map((e) => e.id), ["b", "d", "e", "f"]);
  assert.deepEqual(today.done.map((e) => e.id), ["a", "c"]);
  const past = M.splitDay(events, "2026-12-28", "2026-12-29");
  assert.equal(past.shown.length, 6);   // a past day is read as a whole
  assert.equal(past.done.length, 0);
});

test("plural", () => {
  assert.deepEqual([1, 2, 5, 11, 21, 22, 112].map((n) => M.plural(n, "событие", "события", "событий")),
    ["событие", "события", "событий", "событий", "событие", "события", "событий"]);
});
