/** Главный экран: суммы, напоминания, ближайшие платежи и «мёртвые» подписки. */

import { summarize } from '../billing.js';
import { savingsSummary } from '../insights.js';
import { getReminders } from '../reminders.js';
import { makeConverter, missingRateCurrencies, convertAmount } from '../rates.js';
import { formatDayMonth, relativeDays, todayISO } from '../utils/date.js';
import { formatMoney, plural } from '../utils/format.js';
import { categoryOf, escapeHtml } from './components.js';

function renderReminder(reminder, settings, rates) {
  const icon = reminder.type === 'trial' ? '🎁' : '⏰';
  const title =
    reminder.type === 'trial' ? 'Заканчивается пробный период' : 'Скоро продление';
  const sourceCurrency = reminder.sub.currency || settings.currency;
  const converted = convertAmount(
    reminder.sub.price,
    sourceCurrency,
    settings.currency,
    rates,
  );

  return `
    <li class="reminder reminder-${reminder.severity}">
      <span class="reminder-icon" aria-hidden="true">${icon}</span>
      <div>
        <strong>${title}</strong>
        <p>
          ${escapeHtml(reminder.sub.name)} — ${formatMoney(
            converted ?? reminder.sub.price,
            converted !== null ? settings.currency : sourceCurrency,
          )}
          · ${relativeDays(reminder.daysLeft)}
          (${formatDayMonth(reminder.date)})
        </p>
      </div>
    </li>
  `;
}

export function renderDashboard(state) {
  const { subscriptions, settings, rates } = state;
  const nowISO = todayISO();
  const convert = makeConverter(settings.currency, rates);
  const summary = summarize(subscriptions, nowISO, { convert });
  const savings = savingsSummary(subscriptions, {
    nowISO,
    afterDays: settings.unusedAfterDays,
    convert,
  });
  const reminders = getReminders(subscriptions, settings, nowISO);
  const upcoming = summary.upcoming.slice(0, 6);
  const money = (value) => formatMoney(value, settings.currency);
  const missingRates = missingRateCurrencies(subscriptions, settings.currency, rates);

  const head = `
    <section class="page-head">
      <div>
        <p class="eyebrow">Обзор</p>
        <h1>${money(summary.monthly)} <span class="muted">в месяц</span></h1>
        <p class="lead">
          ${
            summary.activeCount
              ? `${summary.activeCount} ${plural(
                  summary.activeCount,
                  'активная подписка',
                  'активные подписки',
                  'активных подписок',
                )} · ${money(summary.yearly)} в год`
              : 'Добавьте подписки, чтобы увидеть общую картину'
          }
        </p>
      </div>
      <button class="btn btn-primary" type="button" data-action="open-form">+ Подписка</button>
    </section>
  `;

  if (subscriptions.length === 0) {
    return `
      ${head}
      <section class="panel">
        <div class="empty">
          <div class="empty-icon" aria-hidden="true">📊</div>
          <h3>Пока пусто</h3>
          <p>
            Добавьте первую подписку — приложение посчитает суммы за месяц и год,
            покажет календарь платежей, напомнит о продлении и подскажет, где вы переплачиваете.
          </p>
          <div class="row">
            <button class="btn btn-primary" type="button" data-action="open-form">Добавить подписку</button>
            <button class="btn" type="button" data-action="demo">Загрузить пример</button>
          </div>
        </div>
      </section>
    `;
  }

  const stats = `
    <section class="stat-grid">
      <article class="stat-card">
        <p class="stat-label">В месяц</p>
        <p class="stat-value">${money(summary.monthly)}</p>
        <p class="stat-sub">
          ${summary.activeCount}
          ${plural(summary.activeCount, 'активная подписка', 'активные подписки', 'активных подписок')}
        </p>
      </article>
      <article class="stat-card">
        <p class="stat-label">В год</p>
        <p class="stat-value">${money(summary.yearly)}</p>
        <p class="stat-sub">прогноз при текущем наборе</p>
      </article>
      <article class="stat-card is-warn">
        <p class="stat-label">Пробные периоды</p>
        <p class="stat-value">${summary.trialCount}</p>
        <p class="stat-sub">
          ${summary.trialCount ? 'скоро станут платными' : 'активных триалов нет'}
        </p>
      </article>
      <article class="stat-card is-ok">
        <p class="stat-label">Можно сэкономить</p>
        <p class="stat-value">${money(savings.monthly)}</p>
        <p class="stat-sub">
          ${savings.items.length}
          ${plural(savings.items.length, 'подписка', 'подписки', 'подписок')} без использования
        </p>
      </article>
    </section>
  `;

  const conversionWarning = missingRates.length
    ? `
      <p class="panel-note">
        Нет курса для ${escapeHtml(missingRates.join(', '))} — эти подписки не учтены в итогах.
        <a href="#/settings">Обновить курсы</a>
      </p>
    `
    : '';

  const remindersPanel = `
    <section class="panel">
      <header class="panel-head">
        <h2>Напоминания</h2>
        <span class="badge">${reminders.length}</span>
      </header>
      ${
        reminders.length
          ? `<ul class="reminder-list">${reminders
              .map((reminder) => renderReminder(reminder, settings, rates))
              .join('')}</ul>`
          : `<p class="muted">Нечего напоминать: все платежи дальше, чем за ${settings.reminderDaysBefore} дн.</p>`
      }
    </section>
  `;

  const upcomingPanel = `
    <section class="panel">
      <header class="panel-head">
        <h2>Ближайшие 30 дней</h2>
        <span class="badge">${upcoming.length}${
          summary.upcoming.length > upcoming.length ? ` из ${summary.upcoming.length}` : ''
        }</span>
      </header>
      ${
        upcoming.length
          ? `<ul class="tx-list">${upcoming
              .map((item) => {
                const converted = convertAmount(
                  item.amount,
                  item.currency || settings.currency,
                  settings.currency,
                  rates,
                );
                const original = formatMoney(
                  item.amount,
                  item.currency || settings.currency,
                );

                return `
                  <li class="tx cat-${item.sub.category}" title="Исходная цена: ${escapeHtml(original)}">
                    <span class="tx-date">${formatDayMonth(item.date)}</span>
                    <span class="tx-name">
                      <span class="tx-dot" aria-hidden="true"></span>
                      ${escapeHtml(item.sub.name)}
                      <em>${relativeDays(item.daysLeft)}</em>
                    </span>
                    <span class="tx-amount">${formatMoney(
                      converted ?? item.amount,
                      converted !== null ? settings.currency : item.currency || settings.currency,
                    )}</span>
                  </li>
                `;
              })
              .join('')}</ul>`
          : '<p class="muted">В ближайший месяц платежей нет.</p>'
      }
    </section>
  `;

  const unusedPanel = `
    <section class="panel">
      <header class="panel-head">
        <h2>Давно не пользовались</h2>
        <a href="#/savings">Все и расчёт экономии →</a>
      </header>
      ${
        savings.items.length
          ? savings.items
              .slice(0, 4)
              .map(
                (item) => `
                  <a class="unused-row cat-${item.sub.category}" href="#/savings">
                    <span class="sub-icon" aria-hidden="true">${categoryOf(item.sub).emoji}</span>
                    <span class="unused-name">
                      ${escapeHtml(item.sub.name)}
                      <small>${item.days} дн. без отметок использования</small>
                    </span>
                    <span class="unused-cost">
                      ${money(item.monthly)}
                      <small>в месяц</small>
                    </span>
                  </a>
                `,
              )
              .join('')
          : `<p class="muted">Все активные подписки использовались за последние ${settings.unusedAfterDays} дн. Так держать!</p>`
      }
    </section>
  `;

  return `
    ${head}
    ${stats}
    ${conversionWarning}
    <div class="grid-2">
      ${remindersPanel}
      ${upcomingPanel}
    </div>
    ${unusedPanel}
  `;
}
