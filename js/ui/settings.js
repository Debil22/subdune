/** Настройки, уведомления и работа с данными. */

import {
  exactAlarmPermission,
  isNativeApp,
  notificationPermission,
} from '../platform/notifications.js';
import { CURRENCIES, currencyOptionLabel } from '../currencies.js';
import { RATE_REFRESH_OPTIONS, convertAmount } from '../rates.js';
import { formatDate, formatDateTime } from '../utils/date.js';
import { formatMoney } from '../utils/format.js';
import { escapeHtml } from './components.js';

const PERMISSION_TEXT_WEB = {
  granted: 'Разрешены. Напоминания появятся на рабочем столе, пока вкладка открыта.',
  denied: 'Запрещены. Разрешите уведомления для этого сайта в настройках браузера.',
  default: 'Ещё не запрашивались.',
  unsupported: 'Браузер не поддерживает Notification API.',
};

const PERMISSION_TEXT_NATIVE = {
  granted: 'Разрешены. Напоминания придут, даже если приложение закрыто.',
  denied: 'Запрещены. Откройте настройки Android → «Приложения» → AntiSubscriptions → «Уведомления».',
  default: 'Ещё не запрашивались.',
  unsupported: 'Система не поддерживает локальные уведомления.',
};

const PERMISSION_LABEL = {
  granted: 'разрешены',
  denied: 'запрещены',
  default: 'не запрошены',
  unsupported: 'недоступны',
};

export function renderSettings(state) {
  const { settings, subscriptions, rates } = state;
  const permission = notificationPermission();
  const exactAlarm = exactAlarmPermission();
  const native = isNativeApp();
  const permissionText = native ? PERMISSION_TEXT_NATIVE : PERMISSION_TEXT_WEB;
  const usdRate = convertAmount(1, 'USD', settings.currency, rates);
  const ratesUpdated = rates?.fetchedAt
    ? `обновлено ${formatDateTime(rates.fetchedAt)}`
    : rates?.date
      ? `офлайн-снимок от ${formatDate(rates.date)}`
      : 'нет данных';
  const ratesSource =
    rates?.source === 'offline' ? 'встроенный снимок' : rates?.source || '—';
  const ratesLabel =
    rates?.source === 'offline' ? 'офлайн' : rates?.fetchedAt ? 'актуальны' : 'нет данных';

  return `
    <section class="page-head">
      <div>
        <p class="eyebrow">Настройки</p>
        <h1>Параметры приложения</h1>
        <p class="lead">Всё хранится локально на этом устройстве — синхронизации между устройствами пока нет.</p>
      </div>
    </section>

    <section class="panel">
      <h2>Основное</h2>
      <div class="settings-grid">
        <label class="field">
          <span>Валюта отображения</span>
          <select data-setting="currency" data-type="string">
            ${Object.keys(CURRENCIES)
              .map(
                (code) =>
                  `<option value="${code}" ${settings.currency === code ? 'selected' : ''}>${escapeHtml(
                    currencyOptionLabel(code),
                  )}</option>`,
              )
              .join('')}
          </select>
          <span class="hint">Все итоги пересчитываются в эту валюту</span>
        </label>

        <label class="field">
          <span>Порог «давно не пользовался»</span>
          <input
            type="number"
            min="1"
            max="365"
            step="1"
            value="${escapeHtml(settings.unusedAfterDays)}"
            data-setting="unusedAfterDays"
            data-type="number"
          />
          <span class="hint">Дней без отметок использования</span>
        </label>

        <label class="field">
          <span>Напоминать заранее</span>
          <input
            type="number"
            min="0"
            max="60"
            step="1"
            value="${escapeHtml(settings.reminderDaysBefore)}"
            data-setting="reminderDaysBefore"
            data-type="number"
          />
          <span class="hint">Дней до продления или конца триала</span>
        </label>
      </div>
      <p class="panel-note">
        Порог напоминания можно задать отдельно для каждой подписки — он важнее общего.
      </p>
    </section>

    <section class="panel">
      <h2>Курсы валют</h2>
      <div class="settings-grid">
        <label class="field">
          <span>Обновлять курсы</span>
          <select data-setting="rateRefresh" data-type="string">
            ${RATE_REFRESH_OPTIONS.map(
              (option) =>
                `<option value="${option.id}" ${
                  settings.rateRefresh === option.id ? 'selected' : ''
                }>${escapeHtml(option.label)}</option>`,
            ).join('')}
          </select>
          <span class="hint">Проверка выполняется при запуске и возврате в приложение</span>
        </label>

        <label class="field">
          <span>Загружено</span>
          <input type="text" value="${escapeHtml(ratesUpdated)}" readonly />
          <span class="hint">${escapeHtml(ratesSource)}</span>
        </label>

        <label class="field">
          <span>Ориентир</span>
          <input
            type="text"
            value="${escapeHtml(
              usdRate === null ? 'курс недоступен' : `1 USD ≈ ${formatMoney(usdRate, settings.currency)}`,
            )}"
            readonly
          />
          <span class="hint">Курсы пересчитываются в ${escapeHtml(settings.currency)}</span>
        </label>
      </div>
      <div class="row row-spaced">
        <button class="btn" type="button" data-action="refresh-rates">Обновить курсы</button>
        <span class="badge ${rates?.source === 'offline' ? 'badge-warn' : 'badge-active'}">${escapeHtml(
          ratesLabel,
        )}</span>
      </div>
      <p class="panel-note">
        Источник — open.er-api.com (резерв: exchangerate-api.com). Если сети нет,
        используются сохранённые или встроенные курсы. Итоги по подпискам в других
        валютах всегда пересчитываются в валюту отображения.
      </p>
    </section>

    <section class="panel">
      <h2>Уведомления ${native ? '· Android' : ''}</h2>
      <p class="panel-note">${escapeHtml(permissionText[permission] || '')}</p>
      <div class="row row-spaced">
        ${
          permission !== 'granted' && permission !== 'unsupported'
            ? `<button class="btn btn-primary" type="button" data-action="enable-notifications">Разрешить уведомления</button>`
            : ''
        }
        ${
          permission === 'granted'
            ? '<button class="btn" type="button" data-action="test-notification">Проверить уведомление</button>'
            : ''
        }
        <span class="badge ${permission === 'granted' ? 'badge-active' : ''}">${escapeHtml(
          PERMISSION_LABEL[permission] || permission,
        )}</span>
      </div>
      ${
        exactAlarm === 'denied'
          ? `
            <div class="row row-spaced">
              <span class="badge badge-warn">точные будильники запрещены</span>
              <button class="btn" type="button" data-action="open-exact-alarm-settings">Настроить</button>
            </div>
            <p class="panel-note">
              Разрешите AntiSubscriptions доступ «Будильники и напоминания», иначе Android может
              доставить напоминание с задержкой.
            </p>
          `
          : ''
      }
      <p class="panel-note">
        ${
          native
            ? 'Напоминания планируются на 10:00 за выбранное число дней до платежа. Android может задержать доставку в режиме энергосбережения.'
            : 'В веб-версии напоминания проверяются при открытии вкладки и раз в 30 минут. В Android-сборке уведомления планируются заранее и работают в фоне.'
        }
      </p>
    </section>

    <section class="panel">
      <h2>Данные</h2>
      <p class="panel-note">
        Подписок в базе: ${subscriptions.length}. Экспорт — это JSON-файл со всеми подписками
        и настройками, его можно хранить как резервную копию.
      </p>
      <div class="row row-spaced">
        <button class="btn" type="button" data-action="export">Скачать JSON</button>
        <button class="btn" type="button" data-action="import">Импортировать JSON</button>
        <button class="btn" type="button" data-action="demo">Добавить пример</button>
        <button class="btn btn-danger" type="button" data-action="reset">Удалить все данные</button>
      </div>
      <p class="panel-note">
        Импорт заменяет текущий список подписок. Перед импортом лучше сделать экспорт.
        Сброс удаляет подписки и настройки из localStorage без возможности отмены.
      </p>
    </section>

    <section class="panel">
      <h2>Что дальше</h2>
      <p class="panel-note">
        Это скелет. Точки роста: история цен и тарифов, графики расходов, синхронизация
        между устройствами, PWA-установка, фоновые пуши, прогноз экономии «если отменить
        сегодня» и интеграция с почтой для автопоиска подписок. Подробнее — в README.md.
      </p>
    </section>
  `;
}
