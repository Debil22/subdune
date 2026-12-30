/** Экран со списком подписок и фильтрами. */

import { monthlyCost } from '../billing.js';
import { daysUnused } from '../insights.js';
import { makeConverter } from '../rates.js';
import { todayISO } from '../utils/date.js';
import { formatMoney, plural } from '../utils/format.js';
import { emptyState, subscriptionCard } from './components.js';

const FILTERS = [
  { id: 'all', label: 'Все' },
  { id: 'active', label: 'Активные' },
  { id: 'trial', label: 'Пробные' },
  { id: 'paused', label: 'На паузе' },
  { id: 'unused', label: 'Без использования' },
  { id: 'canceled', label: 'Отменённые' },
];

const STATUS_ORDER = { active: 0, paused: 1, canceled: 2 };

function matchesFilter(sub, filter, settings, nowISO) {
  switch (filter) {
    case 'active':
      return sub.status === 'active';
    case 'trial':
      return sub.status === 'active' && Boolean(sub.trialEndsAt && sub.trialEndsAt >= nowISO);
    case 'paused':
      return sub.status === 'paused';
    case 'canceled':
      return sub.status === 'canceled';
    case 'unused':
      return (
        sub.status === 'active' && daysUnused(sub, nowISO) >= settings.unusedAfterDays
      );
    default:
      return true;
  }
}

export function renderSubscriptions(state, ui) {
  const { subscriptions, settings, rates } = state;
  const nowISO = todayISO();
  const filter = FILTERS.some((item) => item.id === ui.filter) ? ui.filter : 'all';
  const convert = makeConverter(settings.currency, rates);

  const head = `
    <section class="page-head">
      <div>
        <p class="eyebrow">Подписки</p>
        <h1>${subscriptions.length} ${plural(
          subscriptions.length,
          'подписка',
          'подписки',
          'подписок',
        )} в базе</h1>
        <p class="lead">Отмечайте использование — так приложение поймёт, что пора отменять.</p>
      </div>
      <button class="btn btn-primary" type="button" data-action="open-form">+ Подписка</button>
    </section>
  `;

  if (subscriptions.length === 0) {
    return `
      ${head}
      <section class="panel">
        <div class="empty">
          <div class="empty-icon" aria-hidden="true">🗂️</div>
          <h3>Список пуст</h3>
          <p>Добавьте подписку вручную или загрузите демо-набор, чтобы посмотреть, как всё работает.</p>
          <div class="row">
            <button class="btn btn-primary" type="button" data-action="open-form">Добавить подписку</button>
            <button class="btn" type="button" data-action="demo">Загрузить пример</button>
          </div>
        </div>
      </section>
    `;
  }

  const visible = subscriptions
    .filter((sub) => matchesFilter(sub, filter, settings, nowISO))
    .sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name, 'ru'),
    );

  const monthly = visible
    .filter((sub) => sub.status === 'active')
    .reduce((sum, sub) => sum + convert(monthlyCost(sub), sub), 0);

  const chips = FILTERS.map(
    (item) => `
      <button
        class="chip ${item.id === filter ? 'is-active' : ''}"
        type="button"
        data-action="filter"
        data-filter="${item.id}"
      >${item.label}</button>
    `,
  ).join('');

  const list = visible.length
    ? `<div class="sub-list">${visible
        .map((sub) => subscriptionCard(sub, { settings, rates, nowISO }))
        .join('')}</div>`
    : emptyState({
        icon: '🔍',
        title: 'Здесь ничего нет',
        text: 'В этой категории пока нет подписок — попробуйте другой фильтр.',
      });

  return `
    ${head}
    <section class="panel">
      <header class="panel-head">
        <div class="row">${chips}</div>
        <span class="muted small">
          ${visible.length} шт. · ${formatMoney(monthly, settings.currency)} в месяц
        </span>
      </header>
      ${list}
    </section>
  `;
}
