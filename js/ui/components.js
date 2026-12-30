/** Общие элементы интерфейса, чтобы вьюхи оставались короткими. */

import { nextPaymentDate } from '../billing.js';
import { daysUnused } from '../insights.js';
import { CATEGORIES, cycleSummary } from '../models.js';
import { convertAmount } from '../rates.js';
import { daysUntil, formatDayMonth, relativeDays, todayISO } from '../utils/date.js';
import { formatMoney } from '../utils/format.js';

export function escapeHtml(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char],
  );
}

export function categoryOf(sub) {
  return CATEGORIES[sub.category] || CATEGORIES.other;
}

export function statusBadge(sub, nowISO = todayISO()) {
  if (sub.status === 'paused') return '<span class="badge">на паузе</span>';
  if (sub.status === 'canceled') return '<span class="badge badge-canceled">отменена</span>';
  if (sub.trialEndsAt && sub.trialEndsAt >= nowISO) {
    return `<span class="badge badge-trial">пробный до ${formatDayMonth(sub.trialEndsAt)}</span>`;
  }
  return '<span class="badge badge-active">активна</span>';
}

export function subscriptionCard(
  sub,
  { settings, rates, nowISO = todayISO() } = {},
) {
  const category = categoryOf(sub);
  const next = nextPaymentDate(sub, nowISO);
  const unusedDays = daysUnused(sub, nowISO);
  const isUnused = sub.status === 'active' && unusedDays >= settings.unusedAfterDays;
  const nextLabel = next
    ? `${formatDayMonth(next)} · ${relativeDays(daysUntil(next, nowISO))}`
    : 'платежей нет';
  const currency = sub.currency || settings.currency;
  const basePrice = convertAmount(sub.price, currency, settings.currency, rates);
  const hasConverted = basePrice !== null;
  const displayAmount = hasConverted ? basePrice : sub.price;
  const displayCurrency = hasConverted ? settings.currency : currency;

  return `
    <article class="sub-card cat-${sub.category}${isUnused ? ' is-unused' : ''}">
      <div class="sub-icon" aria-hidden="true">${category.emoji}</div>
      <div class="sub-body">
        <div class="sub-title">
          <h3>${escapeHtml(sub.name)}</h3>
          ${statusBadge(sub, nowISO)}
          ${isUnused ? `<span class="badge badge-warn">нет отметок ${unusedDays} дн.</span>` : ''}
        </div>
        <p class="sub-meta">
          <span>${escapeHtml(category.label)}</span>
          <span aria-hidden="true">·</span>
          <span>${sub.status === 'active' ? `след. платёж ${nextLabel}` : nextLabel}</span>
        </p>
        ${sub.notes ? `<p class="sub-notes">${escapeHtml(sub.notes)}</p>` : ''}
      </div>
      <div class="sub-price">
        ${formatMoney(displayAmount, displayCurrency)}
        <span class="muted">${cycleSummary(sub)}</span>
        ${
          currency !== settings.currency && hasConverted
            ? `<span class="sub-converted">исходно: ${formatMoney(sub.price, currency)}</span>`
            : ''
        }
      </div>
      <div class="sub-actions">
        ${
          sub.status === 'active'
            ? `<button class="btn btn-ghost" type="button" data-action="mark-used" data-id="${sub.id}" title="Отметить использование сегодня">✓ Использую</button>`
            : ''
        }
        <button class="btn btn-ghost" type="button" data-action="edit" data-id="${sub.id}">Изменить</button>
        ${
          sub.status === 'active'
            ? `<button class="btn btn-ghost" type="button" data-action="pause" data-id="${sub.id}">Пауза</button>`
            : `<button class="btn btn-ghost" type="button" data-action="resume" data-id="${sub.id}">Вернуть</button>`
        }
        <button class="btn btn-ghost btn-danger" type="button" data-action="delete" data-id="${sub.id}" title="Удалить">✕</button>
      </div>
    </article>
  `;
}

export function emptyState({ icon = '🗂️', title, text = '', actionLabel = '', action = '' }) {
  return `
    <div class="empty">
      <div class="empty-icon" aria-hidden="true">${icon}</div>
      <h3>${escapeHtml(title)}</h3>
      ${text ? `<p>${escapeHtml(text)}</p>` : ''}
      ${
        actionLabel && action
          ? `<button class="btn btn-primary" type="button" data-action="${action}">${escapeHtml(actionLabel)}</button>`
          : ''
      }
    </div>
  `;
}
