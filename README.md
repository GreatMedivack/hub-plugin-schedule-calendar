# Календарь событий расписания — плагин Agents Hub

Календарь на странице хаба: в какие дни ждём разовые задания расписания, во сколько и какой агент их ведёт.
Интерфейс — на русском, если язык хаба русский, иначе на английском. [English below](#schedule-calendar--an-agents-hub-plugin).

![Месяц, карточки дня и готовое сообщение о переносе](screenshots/calendar.png)

<img src="screenshots/phone.png" alt="Календарь на телефоне" width="390">

*На снимках — демонстрационный хаб с выдуманными событиями.*

## Что делает

- Кнопка-календарик в шапке списка сессий с числом событий на сегодня и пункт «Календарь» в меню ☰.
- Месяц с отмеченными днями; по дню — карточки: время, подпись, агент, «почему эта дата», текст задания.
- Повторяющиеся проверки — отдельным списком по галочке.
- «Запустить сейчас» и «Перенести» у задания.

**Кнопки ничего не запускают и не переносят сами.** Они отправляют от вашего имени обычное сообщение агенту, который
ведёт задание, и уже агент выполняет его или ставит на новый срок — не мгновенно и со своими вопросами, если они нужны.
Перед отправкой видно, что уйдёт: ваш текст в поле и служебная часть под «Что ещё уйдёт агенту».

Код хаба плагин не меняет, в сторонние сервисы не ходит, в свою папку ничего не пишет. Черновики, открытый день и
отметки «отправлено» хранит браузер.

## Установка и отключение

Из каталога `agents-hub`, если он подключён в вашем хабе:

    hub marketplace install schedule-calendar@agents-hub

Выключить без удаления — «Настройки → Плагины». Удалить — `hub marketplace uninstall schedule-calendar@agents-hub`.

Без каталога: склонируйте этот репозиторий, добавьте запись в `hub.json` и обновите страницу; удаление — убрать запись.

    "extensions": {"schedule-calendar": {"path": "/путь/к/hub-plugin-schedule-calendar", "web": "web/main.js"}}

## Как подписывать события

Подписью события служит начало текста задания:

    📅 продлить сертификат тестового сайта
    Почему эта дата: старый перестанет действовать 2 января
    …дальше — само задание

Первая строка — чего ждём, вторая — почему выбрана эта дата (не обязательна). Без строки «📅» календарь покажет
первую фразу задания.

Чтобы агенты подписывали задания сами, добавьте правило хаба — строку в список `rules` в `hub.json`:

    "Ставишь разовое задание в расписание (hub schedule add --at) — первой строкой текста пиши «📅 <чего ждём, простыми словами, без номеров и сокращений>», второй — «Почему эта дата: <причина>»; причины нет — второй строки не пиши."

## Разработка

Нужен хаб с API плагинов 1.48 или новее. Тесты:

    node --test test/*.test.js

Код — MIT.

# Schedule calendar — an Agents Hub plugin

A calendar on the hub page: on which days you expect one-off schedule jobs, at what time and which agent runs them. The
interface is Russian when the hub language is Russian, English otherwise. The screenshots above show a demo hub with
made-up events.

## What it does

- A calendar button in the header of the session list with the number of today's events, and a “Calendar” item in the
  ☰ menu.
- A month with the marked days; per day, cards with time, label, agent, “why this date” and the job text.
- Recurring checks are a separate list behind a checkbox.
- “Run now” and “Move” on a job.

**The buttons do not run or move anything themselves.** They send an ordinary message from you to the agent that owns the
job, and that agent runs it or sets the new date — not instantly, and with its own questions if it has any. Before
sending you see what will go out: your text in the field and the note under “What else goes to the agent”.

The plugin does not change the hub's code, does not call third-party services and writes nothing into its folder. Drafts,
the open day and “sent” marks are kept by the browser.

## Install and turn off

From the `agents-hub` catalog, if your hub has it connected:

    hub marketplace install schedule-calendar@agents-hub

To turn it off without removing it, use the plugin settings page. To remove it:
`hub marketplace uninstall schedule-calendar@agents-hub`.

Without the catalog: clone this repository, add an entry to `hub.json` and reload the page; to remove, delete the entry.

    "extensions": {"schedule-calendar": {"path": "/path/to/hub-plugin-schedule-calendar", "web": "web/main.js"}}

## How to label events

The label of an event is the beginning of the job text:

    📅 renew the certificate of the test site
    Why this date: the old one expires on January 2
    …then the job itself

The first line is what you expect, the second is why this date was chosen (optional). Without a “📅” line the calendar
shows the first sentence of the job.

To have agents label their jobs themselves, add a hub rule — a line in the `rules` list of `hub.json`:

    "When you put a one-off job on the schedule (hub schedule add --at), make the first line of its text «📅 <what we expect, in plain words, no numbers or abbreviations>» and the second «Why this date: <reason>»; no reason — no second line."

Needs a hub with plugin API 1.48 or newer. License: MIT.
