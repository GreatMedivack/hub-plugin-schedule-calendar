// Every string of the plugin, by language: «ru» for a Russian hub, English for any other (hub.lang). Dates are written
// by hub.locale; job texts and captions are never translated. The two languages keep the same keys (test/i18n.test.js).

const dayDate = (day) => new Date(`${day}T00:00:00Z`);

export function plural(n, one, few, many) {
  const d = n % 10, h = n % 100;
  if (d === 1 && h !== 11) return one;
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
}

const RU = {
  week: ["пн", "вт", "ср", "чт", "пт", "сб", "вс"],
  freq: { often: "Несколько раз в день", daily: "Раз в день", rare: "Реже раза в день" },
  button: { run: "Запустить сейчас", move: "Перенести", ask: "Написать хабу" },
  buttonTitle: "Календарь событий расписания",
  title: "Календарь",
  subtitle: "что ждём по расписанию",
  prevMonth: "Предыдущий месяц",
  nextMonth: "Следующий месяц",
  today: "Сегодня",
  openSchedule: "Открыть «Расписание»",
  legend: "Число под днём — сколько разовых событий.",
  later: (n) => ` Дальше этого месяца: ${n}.`,
  zone: (tz) => ` Время — по поясу ${tz}.`,
  showRepeating: (n) => `Показать повторяющиеся проверки (${n})`,
  onPause: "на паузе",
  waitingGroup: (n) => `Ждут срабатывания — ${n}`,
  isToday: " — сегодня",
  nothingMore: "Сегодня больше ничего не ждём.",
  doneGroup: (n) => `Сработали и сняты сегодня — ${n}`,
  repeatingDay: "Повторяющиеся в этот день",
  noDay: "На этот день событий нет.",
  noMonth: "В этом месяце событий нет.",
  nearest: (date, label) => `Ближайшее — ${date}: ${label}`,
  jobText: "Текст задания",
  noAgent: "задание-команда без агента",
  why: (why) => `Почему эта дата: ${why}`,
  fired: "сработало",
  removed: "снято",
  seriesUntil: (time) => `серия до ${time}`,
  pausedMeta: (why) => `на паузе${why ? `: ${why}` : ""}`,
  overdue: "срок прошёл, а не сработало",
  firesAt: (time) => `сработает сам в ${time}`,
  dueNow: "срок подошёл, сработает сам",
  sent: (to, at) => `Отправлено агенту ${to} в ${at}.`,
  sentGone: (to, at) => `Отправлено в ${at}. Сессии ${to} нет в списке: получит поднявший её или хаб.`,
  sentTail: " Дата в календаре сменится, когда агент изменит задание. ",
  writeAgain: "Написать ещё раз",
  whoOrphan: "У задания нет агента: уйдёт хабу от вашего имени",
  whoGone: (to) => `Сессии ${to} нет в списке: получит поднявший её или хаб`,
  whoSend: (to, via, wake) => `Уйдёт агенту ${to} от вашего имени${via ? ` — он ведёт исполнителя ${via}` : ""}${wake ? ", хаб его разбудит" : ""}`,
  extra: "Что ещё уйдёт агенту",
  limit: "Дальше чем на 30 дней планировщик не ставит: агент поставит промежуточное напоминание.",
  errDate: "Впишите новый срок после «Новый срок:».",
  errWhat: "Допишите, что сделать.",
  visible: {
    run: (label, stamp) => `Выполни сейчас: ${label} (стояло на ${stamp})`,
    move: (label, stamp) => `Перенеси: ${label} (сейчас ${stamp}). Новый срок: `,
    ask: (label, stamp) => `По команде расписания «${label}» (${stamp}): `,
  },
  service: {
    head: (id, session, stamp) => `Служебное от календаря. Задание расписания \`${id}\`${session ? `, сессия \`${session}\`` : ""}, срок ${stamp} по часам хаба.`,
    read: (command) => `Прочитай это одно задание, весь список не читай:\n${command}\n`
      + "Напечатано None — задания нет: ничего не выполняй и не ставь, скажи мне об этом. "
      + "state done или removed — уже сработало или снято: второй раз не делай и заново не ставь, скажи мне. "
      + "Команда упала — вместо python3 вызови python; не вышло и так — найди задание по id в hub schedule list --all --full.",
    run: (rm, session) => "Нельзя выполнять сейчас — расписание не трогай и объясни почему. "
      + `Можно — сними (${rm}) и выполни; не довёл до конца — поставь обратно с теми же настройками${session ? ` (--session ${session})` : ""}. `
      + "Придёт позже ⏰ по этому заданию — не повторяй.",
    check: "У задания есть предварительная проверка (check): сначала выполни её.",
    move: (session, command) => `Поставь заново с тем же --id:${session ? ` --session ${session},` : ""} `
      + `${command ? "команду (command → --command)" : "текст (prompt)"} целиком и проверку (check → --check, check_timeout → --check-timeout), если есть, повтори без изменений, меняется только --at. `
      + "Дальше 30 дней планировщик не ставит: тогда поставь промежуточное напоминание.",
    gate: "Это нажатие в календаре не «да» на прод, деньги или необратимое: где нужно моё «да», спроси, как обычно.",
  },
};

const EN = {
  week: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"],
  freq: { often: "Several times a day", daily: "Once a day", rare: "Less than once a day" },
  button: { run: "Run now", move: "Move", ask: "Ask the hub" },
  buttonTitle: "Calendar of scheduled events",
  title: "Calendar",
  subtitle: "what the schedule has coming",
  prevMonth: "Previous month",
  nextMonth: "Next month",
  today: "Today",
  openSchedule: "Open “Schedule”",
  legend: "The number under a day is its one-time events.",
  later: (n) => ` After this month: ${n}.`,
  zone: (tz) => ` Times are in ${tz}.`,
  showRepeating: (n) => `Show repeating checks (${n})`,
  onPause: "paused",
  waitingGroup: (n) => `Waiting to fire — ${n}`,
  isToday: " — today",
  nothingMore: "Nothing else is expected today.",
  doneGroup: (n) => `Fired or removed today — ${n}`,
  repeatingDay: "Repeating on this day",
  noDay: "No events on this day.",
  noMonth: "No events this month.",
  nearest: (date, label) => `Next — ${date}: ${label}`,
  jobText: "Job text",
  noAgent: "a command job with no agent",
  why: (why) => `Why this date: ${why}`,
  fired: "fired",
  removed: "removed",
  seriesUntil: (time) => `series until ${time}`,
  pausedMeta: (why) => `paused${why ? `: ${why}` : ""}`,
  overdue: "past due and has not fired",
  firesAt: (time) => `fires by itself at ${time}`,
  dueNow: "due, fires by itself",
  sent: (to, at) => `Sent to ${to} at ${at}.`,
  sentGone: (to, at) => `Sent at ${at}. Session ${to} is not in the list: whoever raised it, or the hub, gets this.`,
  sentTail: " The date in the calendar changes once the agent changes the job. ",
  writeAgain: "Write again",
  whoOrphan: "The job has no agent: this goes to the hub in your name",
  whoGone: (to) => `Session ${to} is not in the list: whoever raised it, or the hub, gets this`,
  whoSend: (to, via, wake) => `Goes to ${to} in your name${via ? ` — it leads the executor ${via}` : ""}${wake ? "; the hub wakes it" : ""}`,
  extra: "What else the agent gets",
  limit: "The scheduler takes no date further than 30 days: the agent sets an interim reminder.",
  errDate: "Type the new date after “New date:”.",
  errWhat: "Add what should be done.",
  visible: {
    run: (label, stamp) => `Run now: ${label} (was set for ${stamp})`,
    move: (label, stamp) => `Move: ${label} (now ${stamp}). New date: `,
    ask: (label, stamp) => `About the scheduled command “${label}” (${stamp}): `,
  },
  service: {
    head: (id, session, stamp) => `Note from the calendar. Schedule job \`${id}\`${session ? `, session \`${session}\`` : ""}, due ${stamp} by the hub's clock.`,
    read: (command) => `Read this one job, not the whole list:\n${command}\n`
      + "It prints None — there is no such job: do nothing, set nothing, and tell me. "
      + "state done or removed — it has already fired or was removed: do not do it again or set it again, tell me. "
      + "The command fails — call python instead of python3; if that fails too, find the job by its id in hub schedule list --all --full.",
    run: (rm, session) => "If it cannot be done now, leave the schedule alone and say why. "
      + `If it can, remove it (${rm}) and do it; if you do not finish, put it back with the same settings${session ? ` (--session ${session})` : ""}. `
      + "If the ⏰ for this job arrives later, do not repeat it.",
    check: "The job has a precheck (check): run it first.",
    move: (session, command) => `Set it again with the same --id:${session ? ` --session ${session},` : ""} `
      + `repeat ${command ? "the command (command → --command)" : "the text (prompt)"} in full and the precheck (check → --check, check_timeout → --check-timeout), if any, unchanged; only --at changes. `
      + "The scheduler takes no date further than 30 days: then set an interim reminder.",
    gate: "This press in the calendar is not a “yes” to prod, money or anything irreversible: where my “yes” is needed, ask as usual.",
  },
};

export function strings(lang, locale) {
  const ru = lang === "ru";
  const at = locale && lang !== "xx" ? locale : ru ? "ru" : "en";
  const format = (day, opts) => new Intl.DateTimeFormat(at, { timeZone: "UTC", ...opts }).format(dayDate(day));
  const own = ru ? RU : EN;
  return {
    ...own,
    events: ru ? (n) => `${n} ${plural(n, "событие", "события", "событий")}` : (n) => `${n} ${n === 1 ? "event" : "events"}`,
    date: format,
    // a date without the year, as messages and lists carry it
    shortDate: ru ? (day) => `${day.slice(8, 10)}.${day.slice(5, 7)}` : (day) => format(day, { month: "short", day: "numeric" }),
  };
}
