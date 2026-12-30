/** Модальная форма добавления/редактирования подписки. */

import { CURRENCIES, currencyOptionLabel } from '../currencies.js';
import { CATEGORIES, CYCLE_IDS, CYCLES } from '../models.js';
import { escapeHtml } from './components.js';

function options(map, selected) {
  return Object.entries(map)
    .map(
      ([id, item]) =>
        `<option value="${id}" ${id === selected ? 'selected' : ''}>${escapeHtml(item.label)}</option>`,
    )
    .join('');
}

export function renderSubscriptionForm(sub, { currency = 'RUB', isEdit = false } = {}) {
  const priceValue = sub.price ? escapeHtml(sub.price) : '';

  return `
    <form id="subscription-form" class="form" novalidate>
      <header class="modal-head">
        <h2>${isEdit ? 'Изменить подписку' : 'Новая подписка'}</h2>
        <button class="icon-btn" type="button" data-action="close-form" aria-label="Закрыть">✕</button>
      </header>

      <input type="hidden" name="id" value="${escapeHtml(sub.id || '')}" />
      <div class="form-error" id="form-error" hidden></div>

      <div class="field-row field-row--price">
        <label class="field field-grow">
          <span>Название</span>
          <input
            name="name"
            type="text"
            maxlength="80"
            placeholder="Например, Кинопоиск"
            value="${escapeHtml(sub.name || '')}"
            required
          />
        </label>
        <label class="field">
          <span>Цена</span>
          <input
            name="price"
            type="number"
            min="0"
            step="0.01"
            inputmode="decimal"
            placeholder="0"
            value="${priceValue}"
          />
        </label>
      </div>

      <div class="field-row">
        <label class="field">
          <span>Валюта</span>
          <select name="currency">
            ${Object.keys(CURRENCIES)
              .map(
                (code) =>
                  `<option value="${code}" ${
                    (sub.currency || currency) === code ? 'selected' : ''
                  }>${escapeHtml(currencyOptionLabel(code))}</option>`,
              )
              .join('')}
          </select>
        </label>
        <label class="field">
          <span>Как часто списывают</span>
          <select name="cycle">
            ${CYCLE_IDS.map(
              (id) =>
                `<option value="${id}" ${sub.cycle === id ? 'selected' : ''}>${escapeHtml(
                  CYCLES[id].label,
                )}</option>`,
            ).join('')}
          </select>
        </label>
      </div>

      <label class="field" data-custom-days ${sub.cycle === 'custom' ? '' : 'hidden'}>
        <span>Интервал, дней</span>
        <input
          name="customDays"
          type="number"
          min="1"
          max="3650"
          step="1"
          value="${escapeHtml(sub.customDays || 30)}"
        />
      </label>

      <div class="field-row">
        <label class="field">
          <span>Дата начала <span class="hint">или первого платежа</span></span>
          <input name="startDate" type="date" value="${escapeHtml(sub.startDate || '')}" required />
        </label>
        <label class="field">
          <span>Конец пробного периода <span class="hint">если есть</span></span>
          <input name="trialEndsAt" type="date" value="${escapeHtml(sub.trialEndsAt || '')}" />
        </label>
      </div>

      <div class="field-row">
        <label class="field">
          <span>Категория</span>
          <select name="category">
            ${options(CATEGORIES, sub.category)}
          </select>
        </label>
        <label class="field">
          <span>Напомнить за, дней</span>
          <input
            name="reminderDaysBefore"
            type="number"
            min="0"
            max="60"
            step="1"
            value="${escapeHtml(sub.reminderDaysBefore ?? 3)}"
          />
        </label>
      </div>

      <label class="field">
        <span>Заметка</span>
        <textarea name="notes" maxlength="500" placeholder="Например: семейный тариф, отменить после сериала">${escapeHtml(
          sub.notes || '',
        )}</textarea>
      </label>

      <footer class="modal-foot">
        <button class="btn" type="button" data-action="close-form">Отмена</button>
        <button class="btn btn-primary" type="submit">${isEdit ? 'Сохранить' : 'Добавить подписку'}</button>
      </footer>
    </form>
  `;
}

export function readSubscriptionForm(form) {
  const data = Object.fromEntries(new FormData(form).entries());

  return {
    id: data.id || undefined,
    name: data.name,
    price: data.price,
    currency: data.currency,
    cycle: data.cycle,
    customDays: data.customDays,
    startDate: data.startDate,
    trialEndsAt: data.trialEndsAt || null,
    category: data.category,
    reminderDaysBefore: data.reminderDaysBefore,
    notes: data.notes,
  };
}

export function showFormErrors(form, errors) {
  const box = form.querySelector('#form-error');
  if (!box) return;
  box.hidden = false;
  box.innerHTML = errors.map((error) => `<p>${escapeHtml(error)}</p>`).join('');
}
