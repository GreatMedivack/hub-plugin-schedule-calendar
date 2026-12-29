import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Поле ввода меряет свою высоту по тексту один раз и заново — только при новом тексте или новой ширине.
// «Лампа записи» ставит --wlamp-pad уже после замера, поэтому эта переменная не должна менять высоту текста
// внутри поля (padding сверху/снизу): на телефоне последняя строка уезжала под прокрутку.
test("отступ под «Лампу записи» не меняет высоту поля после замера", () => {
  const css = readFileSync(new URL("../web/style.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const textarea = [...css.matchAll(/([^{}]*textarea[^{}]*)\{([^}]*)\}/g)].flatMap((m) => m[2].split(";"));
  const late = textarea.filter((d) => /^\s*(padding(-top|-bottom|-block[a-z-]*)?|height|min-height|line-height|font[a-z-]*)\s*:.*--wlamp-pad/.test(d));
  assert.deepEqual(late, []);
});
test("на узком экране текст поля всё так же уходит под лампу — внешним отступом", () => {
  const css = readFileSync(new URL("../web/style.css", import.meta.url), "utf8");
  assert.match(css, /\.schcal-field textarea\s*\{[^}]*margin-top:[^;}]*--wlamp-pad/);
});
