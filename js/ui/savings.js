/** Экран экономии: подписки без использования и оценка переплаты. */

import { savingsSummary } from '../insights.js';
import { makeConverter } from '../rates.js';
import { todayISO } from '../utils/date.js';
import { formatMoney, plural } from '../utils/format.js';
import { categoryOf, emptyState, escapeHtml } from './components.js';

export function renderSavings(state) {
  const { subscriptions, settings, rates } = state;
  const nowISO = todayISO();
  const convert = makeConverter(settings.currency, rates);
  const data = savingsSummary(subscriptions, {
    nowISO,
    afterDays: settings.unusedAfterDays,
    convert,
  });
  const money = (value) => formatMoney(value, settings.currency);

  const head = `
    <section class="page-head">
      <div>
        <p class="eyebrow">Экономия</p>
        <h1>${money(data.monthly)} <span class="muted">в месяц можно не тратить</span></h1>
        <p class="lead">
          Это ${data.items.length} ${plural(
            data.items.length,
            'подписка',
            'подписки',
            'подписок',
          )}, которыми не пользовались дольше ${settings.unusedAfterDays} дн.
        </p>
      </div>
      <a class="btn" href="#/settings">Изменить порог</a>
    </section>
  `;

  const stats = `
    <section class="stat-grid">
      <article class="stat-card is-ok">
        <p class="stat-label">Потенциал в месяц</p>
        <p class="stat-value">${money(data.monthly)}</p>
        <p class="stat-sub">если отменить ненужные подписки</p>
      </article>
      <article class="stat-card">
        <p class="stat-label">Потенциал в год</p>
        <p class="stat-value">${money(data.yearly)}</p>
        <p class="stat-sub">при текущих тарифах</p>
      </article>
      <article class="stat-card is-warn">
        <p class="stat-label">Уже потрачено</p>
        <p class="stat-value">${money(data.wasted)}</p>
        <p class="stat-sub">оценка с последней отметки использования</p>
      </article>
      <article class="stat-card">
        <p class="stat-label">Без отметок</p>
        <p class="stat-value">${data.neverUsed}</p>
        <p class="stat-sub">подписок ни разу не отмечали</p>
      </article>
    </section>
  `;

  if (data.items.length === 0) {
    return `
      ${head}
      ${stats}
      <section class="panel">
        ${emptyState({
          icon: '🌱',
          title: 'Экономить пока не на чем',
          text: `Все активные подписки использовались за последние ${settings.unusedAfterDays} дн. Отмечайте использование, чтобы картина оставалась честной.`,
        })}
      </section>
      <section class="panel">
        <h2>Как считается</h2>
        <p class="panel-note">
          Подписка попадает в список, если с её последней отметки «Использую» прошло больше
          ${settings.unusedAfterDays} дн. Для новых подписок без отметок отсчёт идёт от даты добавления.
          «Потенциал» — текущая стоимость таких подписок, «уже потрачено» — стоимость дней
          с последней отметки. Это оценка, а не бухгалтерская точность.
        </p>
      </section>
    `;
  }

  const rows = data.items
    .map((item) => {
      const category = categoryOf(item.sub);
      return `
        <div class="savings-row">
          <div class="savings-sub cat-${item.sub.category}">
            <span class="sub-icon" aria-hidden="true">${category.emoji}</span>
            <span>
              <strong>${escapeHtml(item.sub.name)}</strong>
              <small>${item.days} дн. без использования · ${escapeHtml(category.label)}</small>
            </span>
          </div>
          <div class="savings-cell">${money(item.monthly)}<small>в месяц</small></div>
          <div class="savings-cell">${money(item.yearly)}<small>в год</small></div>
          <div class="savings-cell">${money(item.wasted)}<small>уже потрачено</small></div>
          <div class="row">
            <button class="btn btn-ghost" type="button" data-action="mark-used" data-id="${item.sub.id}">✓ Использую</button>
            <button class="btn btn-ghost" type="button" data-action="pause" data-id="${item.sub.id}">Пауза</button>
            <button class="btn btn-ghost btn-danger" type="button" data-action="delete" data-id="${item.sub.id}" title="Удалить">✕</button>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    ${head}
    ${stats}
    <section class="panel">
      <header class="panel-head">
        <h2>Кандидаты на отмену</h2>
        <span class="badge">${data.items.length}</span>
      </header>
      <div class="savings-row savings-head" aria-hidden="true">
        <div class="savings-cell">Подписка</div>
        <div class="savings-cell">В месяц</div>
        <div class="savings-cell">В год</div>
        <div class="savings-cell">Потрачено</div>
        <div class="savings-cell">Действия</div>
      </div>
      ${rows}
      <p class="panel-note">
        «Потрачено» — оценка стоимости дней с последней отметки использования
        (или с момента добавления, если отметок не было). Ставка считается по средней
        стоимости дня подписки. Отмена и пауза здесь только меняют статус в базе —
        саму подписку в сервисе нужно отменять отдельно.
      </p>
    </section>
    <section class="panel">
      <h2>Как это работает</h2>
      <p class="panel-note">
        Приложение не может узнать, смотрите ли вы фильмы или ходите в зал. Единственный
        надёжный сигнал — ваши отметки «Использую». Чем регулярнее вы их ставите, тем точнее
        список «давно не пользовался» и расчёт экономии. Сейчас порог — 
        ${settings.unusedAfterDays} дн., его можно изменить в настройках.
      </p>
    </section>
  `;
}
