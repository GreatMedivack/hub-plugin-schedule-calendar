import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as M from "../web/model.js";
import { strings } from "../web/i18n.js";

const CYR = /[а-яё]/i;
const ru = strings("ru", "ru"), en = strings("en", "en");
const e = (o) => ({ id: "j1", session: "web", day: "2026-12-30", time: "07:20", label: "Check the build.", command: "", check: false, ...o });

// все строки словаря: значения и всё, что возвращают функции на пробных аргументах
function texts(v, out = []) {
  if (typeof v === "string") out.push(v);
  else if (typeof v === "function") for (const a of [[1, "x", true], [2, "", false], [5, "x", false]]) texts(v(...a), out);
  else if (Array.isArray(v)) v.forEach((x) => texts(x, out));
  else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => /date$/i.test(k) || texts(x, out));
  return out;
}
const shape = (v) => (v && typeof v === "object" && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape(v[k])])) : Array.isArray(v) ? v.length : typeof v);

test("both languages have the same keys", () => assert.deepEqual(shape(en), shape(ru)));

test("the hub language picks: ru is Russian, anything else English", () => {
  assert.equal(strings("ru", "ru").title, "Календарь");
  for (const lang of ["en", "de", "xx", "uk", undefined]) assert.equal(strings(lang, lang).title, "Calendar", String(lang));
});

test("no Russian letters in English", () => {
  assert.deepEqual(texts(en).filter((t) => CYR.test(t)), []);
  for (const kind of ["run", "move", "ask"]) for (const o of [{}, { check: true }, { command: "bin/x", session: "" }]) {
    const all = M.visibleText(kind, e(o), en) + M.serviceText(kind, e(o), en);
    assert.ok(!CYR.test(all), all);
  }
});

test("Russian texts stay as they were", () => {
  assert.equal(M.visibleText("move", e()), "Перенеси: Check the build. (сейчас 30.12 07:20). Новый срок: ");
  assert.deepEqual([ru.button.run, ru.button.move, ru.button.ask], ["Запустить сейчас", "Перенести", "Написать хабу"]);
  assert.deepEqual([1, 2, 5, 21].map(ru.events), ["1 событие", "2 события", "5 событий", "21 событие"]);
});

test("English dates, plurals and messages", () => {
  assert.deepEqual([1, 2, 21].map(en.events), ["1 event", "2 events", "21 events"]);
  assert.equal(M.visibleText("run", e(), en), "Run now: Check the build. (was set for Dec 30, 07:20)");
  assert.equal(M.visibleText("move", e(), en), "Move: Check the build. (now Dec 30, 07:20). New date: ");
});

test("an empty new date is caught in both languages, whichever the page speaks", () => {
  for (const T of [ru, en]) {
    const t = M.visibleText("move", e(), T);
    assert.ok(M.noTerm(t, e(), T) && M.noTerm(t.trim() + "  ", e(), T));
    assert.ok(M.noTerm("Перенеси куда-нибудь. Новый срок:", e(), T));
    assert.ok(M.noTerm("Move it. New date:", e(), T));
    assert.ok(!M.noTerm(t + "friday 10:00", e(), T));
  }
});

test("both «why» lines are understood", () => {
  for (const why of ["Почему эта дата:", "Why this date:"])
    assert.deepEqual(M.caption({ id: "j", prompt: `📅 X\n${why} because\nmore` }), { label: "X", why: "because" }, why);
});

test("the time comes from the page clock when given", () => {
  const job = { id: "j", session: "web", state: "active", kind: "at", next: 2e9, created: 1, prompt: "x" };
  const [ev] = M.build([job], { now: 1e9, tz: "UTC", captions: {}, time: () => "3:33 AM" }).events;
  assert.equal(ev.time, "3:33 AM");
});

test("main.js has no Russian of its own: every string comes from the dictionary", () => {
  const code = readFileSync(new URL("../web/main.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.deepEqual(code.match(/.*[а-яё].*/gi) || [], []);
});
