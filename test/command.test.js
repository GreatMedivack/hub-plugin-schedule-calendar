import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as M from "../web/model.js";
import { strings } from "../web/i18n.js";

// Команда из сообщения агенту — настоящими sh и python, `hub` подставной: печатает заготовленное состояние.
const PROMPT = "📅 Проверить сборку\nПочему эта дата: сутки после выката\nшаг  → дальше\n"
  + "j5  → web  once 30.12 07:20  next 30.12 07:20  (set by x, fired 0)\n\"кавычки\" и $HOME `date`\n";
const job = (id, o) => ({ id, session: "web", state: "active", kind: "at", at: 1, prompt: PROMPT, check: null,
  command: null, ...o });
const STATE = { schedule: {
  j1: job("j1", { check: "test -f 'a b'", check_timeout: 30 }),
  j10: job("j10", { prompt: "другое задание" }),
  "1.0": job("1.0", { prompt: "первое" }),
  "1.00": job("1.00", { prompt: "второе", state: "removed" }),
} };

function hub(script) {
  const dir = mkdtempSync(join(tmpdir(), "schcal-cmd-"));
  writeFileSync(join(dir, "state.json"), JSON.stringify(STATE));
  writeFileSync(join(dir, "hub"), `#!/bin/sh\n${script}\n`);
  chmodSync(join(dir, "hub"), 0o755);
  return dir;
}
const sh = (cmd, dir) => spawnSync("sh", ["-c", cmd], { encoding: "utf8",
  env: { PATH: `${dir}:${process.env.PATH}`, LANG: "C", LC_ALL: "C" } });

// команда — отдельная строка служебной части
const command = (kind, id, lang) => {
  const [e] = M.build([job(id, { next: 2e9, created: 1, when: "", upcoming: [] })], { now: 1e9, tz: "UTC", captions: {} }).events;
  return M.serviceText(kind, e, strings(lang, lang)).split("\n").find((l) => l.startsWith("hub status --json"));
};

test("the command returns exactly one job, whole and verbatim", () => {
  const dir = hub('[ "$*" = "status --json" ] && cat "$(dirname "$0")/state.json"');
  try {
    for (const lang of ["ru", "en"]) for (const kind of ["run", "move"]) {
      const r = sh(command(kind, "j1", lang), dir);
      assert.equal(r.status, 0, r.stderr);
      assert.ok(r.stdout.includes(`--- prompt\n${PROMPT}\n`), r.stdout);
      assert.ok(r.stdout.includes("--- check\ntest -f 'a b'\n"), r.stdout);
      assert.ok(r.stdout.includes("--- check_timeout\n30\n"), r.stdout);
      assert.ok(r.stdout.includes("--- state\nactive\n"), r.stdout);
      assert.ok(!r.stdout.includes("другое задание") && !r.stdout.includes("--- command"), r.stdout);
    }
    assert.ok(sh(command("run", "1.0", "ru"), dir).stdout.includes("--- prompt\nпервое\n"));
    const gone = sh(command("run", "1.00", "ru"), dir).stdout;
    assert.ok(gone.includes("--- state\nremoved\n") && gone.includes("второе") && !gone.includes("первое"), gone);
    assert.equal(sh(command("run", "nope", "ru"), dir).stdout, "None\n");
  } finally { rmSync(dir, { recursive: true }); }
});

test("a broken hub is an error, not «no such job»", () => {
  const dir = hub("echo boom >&2; exit 1");
  try {
    const r = sh(command("run", "j1", "ru"), dir);
    assert.notEqual(r.status, 0);
    assert.ok(!r.stdout.includes("None"));
  } finally { rmSync(dir, { recursive: true }); }
});

test("a strange id stays one argument", () => {
  const dir = hub('cat "$(dirname "$0")/state.json"');
  try {
    assert.equal(sh(M.readCommand("a'; echo pwned; '"), dir).stdout, "None\n");
  } finally { rmSync(dir, { recursive: true }); }
});
