// «Календарь»: the scheduler's dated events by day. Reads the snapshot, sends the owner's own messages; changes nothing.
// Job texts are somebody else's text: textContent only.
import * as M from "./model.js";

const VIEW = "calendar";
const STORE = "schcal.v1";
const DAY_KEPT = 12 * 3600;   // after that the calendar opens on today again
const SENT_OK = ["accepted", "queued", "kept"];
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">'
  + '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/></svg>';
const WEEK = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
const FREQ = { often: "Несколько раз в день", daily: "Раз в день", rare: "Реже раза в день" };
const BUTTON = { run: "Запустить сейчас", move: "Перенести", ask: "Написать хабу" };

export default function register(hub) {
  const el = (tag, cls, text) => hub.el(tag, cls, text);
  const button = (cls, text, onClick) => {
    const b = el("button", cls, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  };

  // what the owner chose on this device: the shown month and day, open fields, unsent drafts, "sent" marks
  let ui = {};
  try { ui = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { /* a broken record: start over */ }
  ui.open ||= {}; ui.drafts ||= {}; ui.sent ||= {};
  if (!(Date.now() / 1000 - (ui.at || 0) < DAY_KEPT)) { delete ui.day; delete ui.month; }
  const save = () => {
    ui.at = Math.floor(Date.now() / 1000);
    try { localStorage.setItem(STORE, JSON.stringify(ui)); } catch { /* no storage: the choice lasts till reload */ }
  };

  // Own labels for jobs without a «📅» line: put {"<id>@<created>": {"label", "why"}} into web/captions.json
  // and set CAPTIONS to its path.
  const CAPTIONS = null;
  let captions = {}, captionsGot = 0;
  if (CAPTIONS) {
    fetch(hub.url(CAPTIONS)).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
      .then((c) => { captions = c; captionsGot++; redraw(); });
  }

  // finished jobs beyond the snapshot's newest ones
  const ended = { list: [], of: "", busy: false, failed: 0 };
  function jobs(snap) {
    const own = snap.schedule || [];
    const done = own.filter((j) => j.state !== "active" && j.state !== "paused");
    const of = `${snap.schedule_ended || 0}|${done.map((j) => `${j.id}@${j.since}`).join(",")}`;
    if ((snap.schedule_ended || 0) <= done.length) { ended.list = []; ended.of = of; return own; }
    if (of !== ended.of && !ended.busy && Date.now() - ended.failed > 60000) {
      ended.busy = true;
      fetch("/api/schedule/ended", { headers: { "X-Hub": "1" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((list) => {
        ended.busy = false;
        if (!Array.isArray(list)) { ended.failed = Date.now(); return; }
        ended.list = list; ended.of = of; redraw();
      });
    }
    return own.concat(ended.list);
  }

  let model = null, modelFor = null, modelAt = "";
  function read(snap) {
    const now = Date.now() / 1000;
    const tz = M.safeZone((snap.settings || []).find?.((s) => s.key === "timezone")?.value);
    const at = `${Math.floor(now / 20)}|${captionsGot}|${ended.of}`;
    if (modelFor !== snap || modelAt !== at) {
      model = { ...M.build(jobs(snap), { now, tz, captions }), now, tz, today: M.dayKey(now, tz), sessions: snap.sessions || [] };
      modelFor = snap; modelAt = at;
    }
    return model;
  }

  const expected = (m) => m.events.filter((e) => e.day === m.today && !["fired", "removed", "paused"].includes(e.state)).length;

  // ---------- the button next to ☰ ----------
  const isOpen = () => location.hash.split("?")[0] === `#/x/${VIEW}`;
  let btn = null, leave = null;
  const paintButton = () => btn?.classList.toggle("schcal-on", isOpen());
  addEventListener("hashchange", paintButton);
  let badge = 0;
  hub.addSlot("sidebar.header", {
    id: "schcal",
    order: 90,
    render(root, snap) {
      if (!btn) {
        btn = button("schcal-btn", "", () => {
          if (!isOpen()) return hub.go(VIEW);
          if (leave) leave(); else location.hash = "#/sessions";
        });
        btn.innerHTML = ICON;
        btn.append(el("span", "schcal-badge"));
        btn.title = "Календарь событий расписания";
        btn.setAttribute("aria-label", btn.title);
      }
      if (btn.parentNode !== root) root.append(btn);
      const n = expected(read(snap));
      const mark = btn.lastChild;
      if (mark.textContent !== String(n || "")) mark.textContent = String(n || "");
      mark.hidden = !n;
      paintButton();
      if (n !== badge) { badge = n; addView(); }
    },
  });

  // ---------- the view ----------
  let shell = null, drawn = "", rootNow = null;
  const cards = new Map();   // event key -> card

  function addView() {
    hub.addView({
      id: VIEW, title: "Календарь", subtitle: "что ждём по расписанию", icon: "web/icon.svg", badge,
      render: (root, snap) => { rootNow = root; draw(snap); },
      open: (root, params, ctx) => { leave = ctx.close; },
    });
  }

  function redraw() {
    modelAt = "";
    const snap = hub.snapshot();
    if (snap && rootNow && isOpen()) draw(snap);
    hub.redraw();
  }
  const changed = () => { save(); redraw(); };

  function build() {
    const view = el("div", "schcal-view");
    const head = el("div", "schcal-head");
    const month = el("span", "schcal-month");
    const step = (d) => () => {
      const [y, mo] = (ui.month || model.today.slice(0, 7)).split("-").map(Number);
      ui.month = new Date(Date.UTC(y, mo - 1 + d, 1)).toISOString().slice(0, 7);
      changed();
    };
    const prev = button("schcal-nav", "‹", step(-1)), next = button("schcal-nav", "›", step(1));
    prev.setAttribute("aria-label", "Предыдущий месяц");
    next.setAttribute("aria-label", "Следующий месяц");
    head.append(prev, month, next, button("schcal-nav", "Сегодня", () => { delete ui.month; delete ui.day; changed(); }));
    const cols = el("div", "schcal-cols"), left = el("div", "schcal-left"), right = el("div", "schcal-right");
    const grid = el("div", "schcal-grid"), legend = el("div", "schcal-legend");
    const toggle = el("label", "schcal-toggle"), box = el("input"), toggleText = el("span");
    box.type = "checkbox";
    box.addEventListener("change", () => { ui.repeating = box.checked; changed(); });
    toggle.append(box, toggleText);
    const repeating = el("div", "schcal-repeating");
    left.append(grid, legend, toggle, repeating);
    const overdue = el("div", "schcal-overdue"), dayhead = el("p", "schcal-dayhead"), list = el("div", "schcal-list"), rare = el("div", "schcal-rarelist");
    const done = el("details", "schcal-past-today"), doneTitle = el("summary", "schcal-group"), doneList = el("div");
    done.append(doneTitle, doneList);
    done.addEventListener("toggle", () => { ui.doneOpen = done.open; save(); });
    right.append(overdue, dayhead, list, done, rare);
    cols.append(left, right);
    view.append(head, cols);
    return { view, month, grid, legend, box, toggleText, repeating, overdue, dayhead, list, done, doneTitle, doneList, rare };
  }

  const dateText = (day, opts) => new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", ...opts }).format(new Date(`${day}T00:00:00Z`));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const eventsWord = (n) => `${n} ${M.plural(n, "событие", "события", "событий")}`;
  const toSchedule = () => button("schcal-link", "Открыть «Расписание»", () => { location.hash = "#/schedule"; });

  function draw(snap) {
    const m = read(snap);
    shell ||= build();
    if (shell.view.parentNode !== rootNow) rootNow.replaceChildren(shell.view);
    const month = ui.month || m.today.slice(0, 7);
    const day = ui.day || m.today;
    const sig = JSON.stringify([month, day, m.today, m.tz, !!ui.repeating, ui.open, ui.sent,
      m.events.map((e) => [e.key, e.ts, e.state, e.label, e.why, e.pausedWhy, e.until, e.session, e.check, e.prompt, e.command,
        M.actions(e, m.now), e.day === day ? M.recipient(e.job, m.sessions) : 0]),
      m.repeating.map((e) => [e.key, e.freq, e.label, e.session, e.next, e.state])]);
    if (sig === drawn) return;
    drawn = sig;
    drawMonth(m, month, day);
    drawRepeating(m);
    drawDay(m, day);
  }

  function select(day) {
    ui.day = day;
    ui.month = day.slice(0, 7);
    changed();
  }

  function drawMonth(m, month, day) {
    const [y, mo] = month.split("-").map(Number);
    shell.month.textContent = cap(dateText(`${month}-01`, { month: "long" })) + " " + y;
    const counts = new Map();
    for (const e of m.events) counts.set(e.day, (counts.get(e.day) || 0) + 1);
    const rare = new Set();
    if (ui.repeating) for (const r of m.repeating) if (r.freq === "rare") for (const t of r.upcoming) rare.add(M.dayKey(t, m.tz));
    // the same buttons stay: a redraw must not take the focus away
    const days = M.monthGrid(y, mo);
    if (!shell.grid.childElementCount) shell.grid.append(...WEEK.map((d) => el("span", "schcal-wd", d)));
    const have = [...shell.grid.querySelectorAll(".schcal-day")];
    while (have.length > days.length) have.pop().remove();
    while (have.length < days.length) {
      const b = button("schcal-day", "", () => select(b.dataset.day));
      b.append(el("span"), el("span", "schcal-n"));
      shell.grid.append(b);
      have.push(b);
    }
    days.forEach((d, i) => {
      const b = have[i], n = counts.get(d) || 0;
      b.dataset.day = d;
      b.firstChild.textContent = String(Number(d.slice(8)));
      b.lastChild.textContent = n ? String(n) : rare.has(d) ? "·" : "";
      const other = d.slice(0, 7) !== month;
      b.className = ["schcal-day", n && "schcal-has", d < m.today && "schcal-past", other && !n && "schcal-other",
        d === m.today && "schcal-today", d === day && "schcal-sel"].filter(Boolean).join(" ");
      b.setAttribute("aria-label", `${dateText(d, { day: "numeric", month: "long" })}${n ? `, ${eventsWord(n)}` : ""}`);
      b.setAttribute("aria-pressed", String(d === day));
    });
    const last = days.at(-1);
    const later = m.events.filter((e) => e.day > last && e.state !== "fired" && e.state !== "removed").length;
    shell.legend.textContent = "Число под днём — сколько разовых событий." + (later ? ` Дальше этого месяца: ${later}.` : "")
      + (m.tz !== M.safeZone() ? ` Время — по поясу ${m.tz}.` : "");
  }

  function drawRepeating(m) {
    shell.box.checked = !!ui.repeating;
    shell.toggleText.textContent = `Показать повторяющиеся проверки (${m.repeating.length})`;
    shell.repeating.replaceChildren();
    if (!ui.repeating) return;
    for (const [freq, title] of Object.entries(FREQ)) {
      const some = m.repeating.filter((r) => r.freq === freq).sort((a, b) => (a.next || 9e12) - (b.next || 9e12));
      if (!some.length) continue;
      shell.repeating.append(el("p", "schcal-group", `${title} — ${some.length}`));
      for (const r of some) shell.repeating.append(line(r, r.state === "paused" ? "на паузе" : r.next ? soonText(m, r.next) : "", r));
    }
    shell.repeating.append(toSchedule());
  }

  const soonText = (m, ts) => {
    const d = M.dayKey(ts, m.tz);
    return d === m.today ? M.hhmm(ts, m.tz) : `${d.slice(8, 10)}.${d.slice(5, 7)}`;
  };
  const line = (e, when) => {
    const row = el("div", "schcal-line");
    row.append(el("span", "schcal-time", when), el("span", "schcal-linetext", e.session ? `${e.label} · ${e.session}` : e.label));
    return row;
  };

  function drawDay(m, day) {
    const late = m.events.filter((e) => e.state === "overdue" && e.day !== day);
    shell.overdue.replaceChildren(...(late.length ? [el("p", "schcal-group", `Ждут срабатывания — ${late.length}`),
      ...late.map((e) => button("schcal-link", `${e.day.slice(8, 10)}.${e.day.slice(5, 7)} ${e.time} · ${e.label}`, () => select(e.day)))] : []));
    const some = m.events.filter((e) => e.day === day);
    shell.dayhead.textContent = cap(dateText(day, { weekday: "long", day: "numeric", month: "long" }))
      + (day === m.today ? " — сегодня" : "") + (some.length ? `${day === m.today ? ", " : " — "}${eventsWord(some.length)}` : "");
    const { shown, done } = M.splitDay(some, day, m.today);
    const wanted = shown.map((e) => card(m, e));
    if (!some.length) wanted.push(empty(m, day));
    else if (!shown.length) wanted.push(el("p", "schcal-empty", "Сегодня больше ничего не ждём."));
    place(shell.list, wanted);
    place(shell.doneList, done.map((e) => card(m, e)));
    shell.done.hidden = !done.length;
    shell.doneTitle.textContent = `Сработали и сняты сегодня — ${done.length}`;
    if (shell.done.open !== !!ui.doneOpen) shell.done.open = !!ui.doneOpen;
    const rare = ui.repeating ? m.repeating.filter((r) => r.freq === "rare").flatMap((r) =>
      r.upcoming.filter((t) => M.dayKey(t, m.tz) === day).map((t) => [t, r])) : [];
    shell.rare.replaceChildren(...(rare.length ? [el("p", "schcal-group", "Повторяющиеся в этот день"),
      ...rare.sort((a, b) => a[0] - b[0]).map(([t, r]) => line(r, M.hhmm(t, m.tz)))] : []));
  }

  // what already stands in place is not moved: a moved field loses the cursor
  function place(box, wanted) {
    const keep = new Set(wanted);
    for (const node of [...box.children]) if (!keep.has(node)) node.remove();
    let cursor = box.firstChild;
    for (const node of wanted) {
      if (node === cursor) cursor = node.nextSibling;
      else box.insertBefore(node, cursor);
    }
  }

  function empty(m, day) {
    const month = day.slice(0, 7);
    const box = el("p", "schcal-empty", "На этот день событий нет.");
    if (!m.events.some((e) => e.day.slice(0, 7) === month)) box.textContent = "В этом месяце событий нет.";
    const next = m.events.find((e) => e.day > day && e.state !== "fired" && e.state !== "removed");
    if (next) box.append(" ", button("schcal-link", `Ближайшее — ${dateText(next.day, { day: "numeric", month: "long" })}: ${next.label}`, () => select(next.day)));
    return box;
  }

  // ---------- a card of one event ----------
  function card(m, e) {
    let c = cards.get(e.key);
    if (!c) {
      const node = el("div", "schcal-card"), info = el("div"), acts = el("div", "schcal-actions");
      const more = el("details", "schcal-prompt"), pre = el("pre", "schcal-pre");
      more.append(el("summary", "", "Текст задания"), pre);
      const after = el("div", "schcal-after");
      node.append(info, acts, more, after);
      cards.set(e.key, c = { node, info, acts, more, pre, after, fields: {} });
    }
    const past = e.state === "fired" || e.state === "removed";
    c.node.classList.toggle("schcal-done", past);
    const row = el("div", "schcal-row");
    row.append(el("span", "schcal-time", e.time), el("span", "schcal-label", e.label));
    const meta = el("div", "schcal-meta");
    const note = (text, cls) => meta.append(el("div", cls, text));
    note(e.session || "задание-команда без агента");
    if (e.why) note(`Почему эта дата: ${e.why}`);
    if (e.state === "fired") note("сработало");
    if (e.state === "removed") note("снято");
    if (e.state === "series") note(`серия до ${e.until}`);
    if (e.state === "paused") note(`на паузе${e.pausedWhy ? `: ${e.pausedWhy}` : ""}`, "schcal-warn");
    if (e.state === "overdue") note("срок прошёл, а не сработало", "schcal-warn");
    if (e.state === "waiting" && !M.actions(e, m.now).includes("run") && e.session) note(e.ts > m.now ? `сработает сам в ${e.time}` : "срок подошёл, сработает сам");
    c.info.replaceChildren(row, meta);
    const text = e.prompt || e.command;
    if (c.pre.textContent !== text) c.pre.textContent = text;
    c.more.hidden = !text;

    const can = M.actions(e, m.now);
    const open = can.includes(ui.open[e.key]) ? ui.open[e.key] : "";
    const sent = ui.sent[e.key]?.ts === e.ts ? ui.sent[e.key] : null;
    const buttons = can.map((kind) => {
      const b = button("schcal-act", BUTTON[kind], () => act(m, e, kind));
      b.classList.toggle("schcal-chosen", open === kind);
      return b;
    });
    if (e.state === "paused" || e.state === "series") buttons.push(toSchedule());
    // the same buttons stay where nothing changed: keyboard focus is not lost on a redraw
    const acts = JSON.stringify([can, open, e.state, sent ? 1 : 0, e.ts]);
    if (c.actsSig !== acts) { c.actsSig = acts; c.acts.replaceChildren(...(sent ? [] : buttons)); }

    const wanted = sent ? sentNote(e, sent) : open ? field(m, c, e, open) : null;
    if (c.after.firstChild !== wanted) c.after.replaceChildren(...(wanted ? [wanted] : []));
    return c.node;
  }

  function act(m, e, kind) {
    if (ui.open[e.key] === kind) delete ui.open[e.key];
    else ui.open[e.key] = kind;
    changed();
    const f = ui.open[e.key] && cards.get(e.key)?.fields[kind];
    // focus at once (a phone opens the keyboard only inside the tap); scroll after the field has grown to its text
    if (f) { f.input.focus(); requestAnimationFrame(() => requestAnimationFrame(() => f.box.scrollIntoView({ block: "nearest" }))); }
  }

  function sentNote(e, sent) {
    const box = el("div", "schcal-sent", `${sent.gone ? `Отправлено в ${sent.at}. Сессии ${sent.to} нет в списке: получит поднявший её или хаб.` : `Отправлено агенту ${sent.to} в ${sent.at}.`} Дата в календаре сменится, когда агент изменит задание. `);
    box.append(button("schcal-link", "Написать ещё раз", () => { delete ui.sent[e.key]; changed(); }));
    return box;
  }

  const whoText = (r) => (r.orphan ? "У задания нет агента: уйдёт хабу от вашего имени"
    : r.gone ? `Сессии ${r.to} нет в списке: получит поднявший её или хаб`
      : `Уйдёт агенту ${r.to} от вашего имени${r.via ? ` — он ведёт исполнителя ${r.via}` : ""}${r.wake ? ", хаб его разбудит" : ""}`);

  function field(m, c, e, kind) {
    const r = M.recipient(e.job, m.sessions);
    let f = c.fields[kind];
    if (!f) {
      const key = `${e.key}:${kind}`;
      f = { key, e, r, to: r.to, who: whoText(r) };
      f.input = hub.input({ to: r.to, key, send: (body) => send(f, kind, body) });
      f.box = el("div", "schcal-field");
      const more = el("details", "schcal-service");
      f.service = el("p", "schcal-pre");
      more.append(el("summary", "", "Что ещё уйдёт агенту"), f.service);
      f.whoLine = el("div", "schcal-who", f.who);
      f.box.append(f.input.node, f.whoLine, ...(kind === "move" ? [el("div", "schcal-limit", "Дальше чем на 30 дней планировщик не ставит: агент поставит промежуточное напоминание.")] : []), more);
      f.input.node.addEventListener("input", () => { ui.drafts[key] = f.input.draft().text; save(); });
      f.input.set({ text: ui.drafts[key] || M.visibleText(kind, e) });
      c.fields[kind] = f;
    }
    f.e = e;
    f.r = r;
    const who = whoText(r);
    if (f.to !== r.to || f.who !== who) { f.to = r.to; f.who = who; f.whoLine.textContent = who; f.input.set({ to: r.to }); }
    const service = M.serviceText(kind, e);
    if (f.service.textContent !== service) f.service.textContent = service;
    return f.box;
  }

  async function send(f, kind, body) {
    const { e, r, key } = f;
    if (kind === "move" && M.noTerm(body.text, e)) return { error: "Впишите новый срок после «Новый срок:»." };
    if (kind === "ask" && body.text.trim() === M.visibleText("ask", e).trim()) return { error: "Допишите, что сделать." };
    const receipt = await hub.send({ ...body, session: r.to, text: `${body.text}\n\n${M.serviceText(kind, e)}`,
      action: true, ...(r.wake ? { wake: true } : {}) });
    if (SENT_OK.includes(receipt.receipt)) {
      delete ui.drafts[key];
      delete ui.open[e.key];
      ui.sent[e.key] = { ts: e.ts, to: r.to, gone: r.gone, at:M.hhmm(Date.now() / 1000, model.tz) };
      delete cards.get(e.key)?.fields[kind];
      setTimeout(changed);
    } else {
      ui.drafts[key] = body.text;
      save();
    }
    return receipt;
  }

  hub.addStyle("web/style.css");
  addView();
}
