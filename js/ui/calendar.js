/** Календарь платежей на месяц. */

import { occurrencesBetween } from '../billing.js';
import {
  formatDayMonth,
  formatMonthTitle,
  formatWeekday,
  monthMatrix,
  parseISODate,
  relativeDays,
  todayISO,
  toISODate,
  daysUntil,
} from '../utils/date.js';
import { formatMoney } from '../utils/format.js';
import { makeConverter } from '../rates.js';
import { escapeHtml } from './components.js';

export function renderCalendar(state, ui) {
  const { subscriptions, settings, rates } = state;
  const nowISO = todayISO();
  const convert = makeConverter(settings.currency, rates);
  const cursor = ui.calendarMonth instanceof Date ? ui.calendarMonth : new Date();
  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const weeks = monthMatrix(year, month);
  const gridFrom = toISODate(weeks[0][0]);
  const gridTo = toISODate(weeks[5][6]);

  const eventsByDate = new Map();
  let monthTotal = 0;
  let monthCount = 0;

  for (const sub of subscriptions) {
    for (const date of occurrencesBetween(sub, gridFrom, gridTo)) {
      const list = eventsByDate.get(date) || [];
      list.push(sub);
      eventsByDate.set(date, list);

      const parsed = parseISODate(date);
      if (parsed.getFullYear() === year && parsed.getMonth() === month) {
        monthTotal += convert(Number(sub.price) || 0, sub);
        monthCount += 1;
      }
    }
  }

  const cells = weeks
    .flat()
    .map((date) => {
      const iso = toISODate(date);
      const events = eventsByDate.get(iso) || [];
      const shown = events.slice(0, 2);
      const classes = ['cal-cell'];

      if (date.getMonth() !== month) classes.push('is-outside');
      if (iso === nowISO) classes.push('is-today');

      const title = events.length
        ? events
            .map(
              (sub) =>
                `${sub.name} — ${formatMoney(
                  convert(Number(sub.price) || 0, sub),
                  settings.currency,
                )}`,
            )
            .join('\n')
        : 'Добавить подписку с этой датой';

      return `
        <button
          class="${classes.join(' ')}"
          type="button"
          data-action="open-form"
          data-date="${iso}"
          title="${escapeHtml(title)}"
        >
          <span class="cal-num">${date.getDate()}</span>
          ${shown
            .map(
              (sub) => `
                <span class="cal-event cat-${sub.category}">
                  <span class="cal-event-name">${escapeHtml(sub.name)}</span>
                </span>
              `,
            )
            .join('')}
          ${
            events.length > 2
              ? `<span class="cal-more">+${events.length - 2} ещё</span>`
              : ''
          }
        </button>
      `;
    })
    .join('');

  const monthEvents = [...eventsByDate.entries()]
    .filter(([iso]) => {
      const parsed = parseISODate(iso);
      return parsed.getFullYear() === year && parsed.getMonth() === month;
    })
    .sort(([a], [b]) => a.localeCompare(b));

  const monthList = monthEvents.length
    ? `<ul class="tx-list">${monthEvents
        .map(
          ([iso, subs]) => `
            <li class="tx">
              <span class="tx-date">${formatDayMonth(iso)}</span>
              <span class="tx-name">
                ${subs
                  .map(
                    (sub) => `
                      <span class="tx-sub cat-${sub.category}">
                        <span class="tx-dot" aria-hidden="true"></span>
                        ${escapeHtml(sub.name)}
                      </span>
                    `,
                  )
                  .join('<span class="muted">, </span>')}
                <em>${relativeDays(daysUntil(iso, nowISO))}</em>
              </span>
              <span class="tx-amount">
                ${formatMoney(
                  subs.reduce(
                    (sum, sub) => sum + convert(Number(sub.price) || 0, sub),
                    0,
                  ),
                  settings.currency,
                )}
              </span>
            </li>
          `,
        )
        .join('')}</ul>`
    : `<p class="muted">В этом месяце платежей нет. Нажмите на любой день, чтобы добавить подписку с этой датой.</p>`;

  return `
    <section class="page-head">
      <div>
        <p class="eyebrow">Календарь</p>
        <h1>Предстоящие платежи</h1>
        <p class="lead">Нажмите на день, чтобы добавить подписку с нужной датой первого платежа.</p>
      </div>
      <button class="btn btn-primary" type="button" data-action="open-form">+ Подписка</button>
    </section>

    <section class="panel">
      <div class="cal-toolbar">
        <button class="icon-btn" type="button" data-action="cal-prev" aria-label="Предыдущий месяц">←</button>
        <h2>${formatMonthTitle(cursor)}</h2>
        <button class="icon-btn" type="button" data-action="cal-next" aria-label="Следующий месяц">→</button>
        <button class="btn" type="button" data-action="cal-today">Сегодня</button>
        <span class="cal-total">
          ${monthCount} ${monthCount === 1 ? 'платёж' : 'платежей'} ·
          ${formatMoney(monthTotal, settings.currency)}
        </span>
      </div>

      <div class="cal-grid cal-head" aria-hidden="true">
        ${weeks[0].map((date) => `<span>${formatWeekday(date)}</span>`).join('')}
      </div>
      <div class="cal-grid">
        ${cells}
      </div>
      <p class="panel-note">
        Серые дни относятся к соседним месяцам. Сумма сверху — фактические списания
        в этом календарном месяце, а не средняя стоимость подписок.
      </p>
    </section>

    <section class="panel">
      <header class="panel-head">
        <h2>Платежи в этом месяце</h2>
        <span class="badge">${monthEvents.reduce((sum, [, subs]) => sum + subs.length, 0)}</span>
      </header>
      ${monthList}
    </section>
  `;
}
