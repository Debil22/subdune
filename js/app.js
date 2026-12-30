/** Точка входа: маршрутизация, обработка событий и запуск приложения. */

import { blankSubscription } from './models.js';
import {
  isNativeApp,
  notificationPermission,
  notifyWebReminders,
  openExactAlarmSettings,
  refreshExactAlarmStatus,
  refreshNotificationPermission,
  requestNotificationPermission,
  sendTestNotification,
  syncNativeReminders,
} from './platform/notifications.js';
import { exportDataFile } from './platform/files.js';
import { getReminders } from './reminders.js';
import { fetchRates, ratesAreStale } from './rates.js';
import { store } from './store.js';
import { addMonths, todayISO } from './utils/date.js';
import { renderCalendar } from './ui/calendar.js';
import { renderDashboard } from './ui/dashboard.js';
import {
  readSubscriptionForm,
  renderSubscriptionForm,
  showFormErrors,
} from './ui/form.js';
import { renderSavings } from './ui/savings.js';
import { renderSettings } from './ui/settings.js';
import { renderSubscriptions } from './ui/subscriptions.js';

const VIEWS = {
  dashboard: renderDashboard,
  subscriptions: renderSubscriptions,
  calendar: renderCalendar,
  savings: renderSavings,
  settings: renderSettings,
};

const ui = {
  filter: 'all',
  calendarMonth: new Date(),
};

// На слабых устройствах (2 ГБ RAM и меньше) отключаем тяжёлые эффекты.
const deviceMemory = Number(navigator.deviceMemory) || 0;
if (deviceMemory > 0 && deviceMemory <= 2) {
  document.documentElement.classList.add('is-lite');
}

const els = {
  view: document.getElementById('view'),
  tabs: document.getElementById('tabs'),
  bottomNav: document.getElementById('bottom-nav'),
  modal: document.getElementById('modal'),
  toast: document.getElementById('toast'),
  importFile: document.getElementById('import-file'),
};

let lastRoute = null;

function currentRoute() {
  const route = location.hash.replace(/^#\/?/, '').split('?')[0];
  return Object.prototype.hasOwnProperty.call(VIEWS, route) ? route : 'dashboard';
}

function render() {
  const route = currentRoute();
  els.view.innerHTML = VIEWS[route](store.state, ui);

  for (const link of document.querySelectorAll('.tabs a[data-view], .bottom-nav a[data-view]')) {
    const active = link.dataset.view === route;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  if (lastRoute !== null && route !== lastRoute) {
    els.view.classList.remove('view-enter');
    void els.view.offsetWidth;
    els.view.classList.add('view-enter');
  }

  lastRoute = route;
}

/* ---------- Тосты ---------- */

let toastTimer = 0;

function toast(message, type = 'ok') {
  els.toast.textContent = message;
  els.toast.className = `toast is-visible${type === 'error' ? ' toast-error' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.className = 'toast';
  }, 2800);
}

/* ---------- Модальная форма ---------- */

function openForm(id = null, presetDate = null) {
  const subscription = id
    ? store.get(id)
    : blankSubscription({
        startDate: presetDate || todayISO(),
        currency: store.state.settings.currency,
      });

  if (!subscription) {
    toast('Подписка не найдена', 'error');
    return;
  }

  els.modal.innerHTML = renderSubscriptionForm(subscription, {
    currency: store.state.settings.currency,
    isEdit: Boolean(id),
  });
  els.modal.showModal();
  fitModal();

  if (window.innerWidth >= 720) {
    els.modal.querySelector('input[name="name"]')?.focus();
  }
}

/** Держит диалог в пределах видимой области, когда открыта клавиатура. */
function fitModal() {
  if (!els.modal.open) return;

  const viewportHeight = window.visualViewport?.height || window.innerHeight;
  els.modal.style.maxHeight = `${Math.max(240, Math.round(viewportHeight - 24))}px`;
}

function closeForm() {
  els.modal.close();
  els.modal.style.maxHeight = '';
}

window.visualViewport?.addEventListener('resize', fitModal);
window.visualViewport?.addEventListener('scroll', fitModal);

/* ---------- Данные ---------- */

async function exportData() {
  try {
    const result = await exportDataFile(store.exportJSON());
    if (result === 'shared') toast('Открыто меню «Поделиться»');
    else if (result === 'downloaded') toast('Файл экспорта скачан');
    else if (result === 'canceled') toast('Экспорт отменён');
  } catch (error) {
    console.warn('[subdune] Не удалось экспортировать данные', error);
    toast('Не удалось экспортировать данные', 'error');
  }
}

async function enableNotifications() {
  const permission = await requestNotificationPermission();

  if (permission === 'granted') {
    store.setSettings({ notificationsEnabled: true });
    toast('Уведомления включены');
    checkReminders();
    return;
  }
  if (permission === 'denied') {
    toast(
      isNativeApp()
        ? 'Уведомления запрещены в настройках Android'
        : 'Браузер запретил уведомления',
      'error',
    );
    return;
  }
  if (permission === 'unsupported') {
    toast('Уведомления не поддерживаются на этом устройстве', 'error');
    return;
  }
  toast('Разрешение не выдано');
}

function checkReminders() {
  const reminders = getReminders(store.state.subscriptions, store.state.settings, todayISO());

  if (isNativeApp()) {
    syncNativeReminders(reminders, {
      currency: store.state.settings.currency,
      rates: store.state.rates,
    }).catch((error) => {
      console.warn('[subdune] Не удалось синхронизировать уведомления', error);
    });
    return;
  }

  if (notificationPermission() !== 'granted') return;
  notifyWebReminders(reminders, {
    currency: store.state.settings.currency,
    rates: store.state.rates,
    nowISO: todayISO(),
  });
}

let reminderSyncTimer = 0;

function scheduleReminderSync() {
  clearTimeout(reminderSyncTimer);
  reminderSyncTimer = setTimeout(checkReminders, 500);
}

/* ---------- Курсы валют ---------- */

let lastRateAttempt = 0;

async function refreshRatesIfNeeded({ force = false, notify = false } = {}) {
  const { settings, rates } = store.state;

  if (!force && settings.rateRefresh === 'manual') return;
  if (!force && !ratesAreStale(rates, settings.rateRefresh)) return;
  if (!force && Date.now() - lastRateAttempt < 5 * 60 * 1000) return;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (notify) toast('Нет сети — используются сохранённые курсы', 'error');
    return;
  }

  lastRateAttempt = Date.now();

  try {
    const next = await fetchRates('USD');
    store.setRates(next);
    if (notify) toast('Курсы обновлены');
  } catch (error) {
    console.warn('[subdune] Не удалось обновить курсы', error);
    if (notify) toast('Не удалось обновить курсы', 'error');
  }
}

/* ---------- События ---------- */

document.addEventListener('click', async (event) => {
  const trigger = event.target.closest('[data-action]');
  if (!trigger) return;

  const { action, id, date, filter } = trigger.dataset;

  try {
    switch (action) {
      case 'open-form':
        openForm(id || null, date || null);
        break;
      case 'close-form':
        closeForm();
        break;
      case 'edit':
        openForm(id);
        break;
      case 'delete': {
        const subscription = store.get(id);
        if (subscription && confirm(`Удалить «${subscription.name}»? Это действие нельзя отменить.`)) {
          store.remove(id);
          toast('Подписка удалена');
        }
        break;
      }
      case 'mark-used':
        store.markUsed(id);
        toast('Отмечено: подписка использована сегодня');
        break;
      case 'pause':
        store.setStatus(id, 'paused');
        toast('Подписка поставлена на паузу');
        break;
      case 'resume':
        store.setStatus(id, 'active');
        toast('Подписка снова активна');
        break;
      case 'filter':
        ui.filter = filter || 'all';
        render();
        break;
      case 'cal-prev':
        ui.calendarMonth = addMonths(ui.calendarMonth, -1);
        render();
        break;
      case 'cal-next':
        ui.calendarMonth = addMonths(ui.calendarMonth, 1);
        render();
        break;
      case 'cal-today':
        ui.calendarMonth = new Date();
        render();
        break;
      case 'enable-notifications':
        await enableNotifications();
        break;
      case 'test-notification': {
        const result = await sendTestNotification();
        if (result === 'scheduled') toast('Уведомление придёт через 5 секунд');
        else if (result === 'shown') toast('Тестовое уведомление показано');
        else if (result === 'denied') toast('Сначала разрешите уведомления', 'error');
        else toast('Уведомления не поддерживаются', 'error');
        break;
      }
      case 'open-exact-alarm-settings': {
        const opened = await openExactAlarmSettings();
        if (!opened) toast('Не удалось открыть настройки', 'error');
        break;
      }
      case 'refresh-rates':
        await refreshRatesIfNeeded({ force: true, notify: true });
        break;
      case 'export':
        await exportData();
        break;
      case 'import':
        els.importFile.click();
        break;
      case 'demo':
        store.seedDemo();
        toast('Демо-подписки добавлены');
        break;
      case 'reset':
        if (confirm('Удалить все подписки и настройки? Это действие нельзя отменить.')) {
          store.reset();
          toast('Все данные удалены');
        }
        break;
      default:
        break;
    }
  } catch (error) {
    console.error(error);
    toast(error.message || 'Что-то пошло не так', 'error');
  }
});

document.addEventListener('submit', (event) => {
  if (!event.target.matches('#subscription-form')) return;
  event.preventDefault();

  const form = event.target;
  const data = readSubscriptionForm(form);
  const isEdit = Boolean(data.id && store.get(data.id));

  try {
    if (isEdit) {
      store.update(data.id, data);
    } else {
      store.add(data);
    }
    els.modal.close();
    els.modal.style.maxHeight = '';
    toast(isEdit ? 'Подписка обновлена' : 'Подписка добавлена');
  } catch (error) {
    showFormErrors(form, error.errors || [error.message || 'Не удалось сохранить подписку']);
  }
});

document.addEventListener('change', (event) => {
  const setting = event.target.closest('[data-setting]');
  if (setting) {
    const value =
      setting.dataset.type === 'number' ? Number(setting.value) : setting.value;
    store.setSettings({ [setting.dataset.setting]: value });
    return;
  }

  if (event.target.matches('select[name="cycle"]')) {
    const customField = event.target.form?.querySelector('[data-custom-days]');
    if (customField) customField.hidden = event.target.value !== 'custom';
  }
});

els.modal.addEventListener('click', (event) => {
  if (event.target === els.modal) closeForm();
});

els.modal.addEventListener('close', () => {
  els.modal.style.maxHeight = '';
});

els.importFile.addEventListener('change', async () => {
  const file = els.importFile.files?.[0];
  if (!file) return;

  try {
    const count = store.importJSON(await file.text());
    toast(`Импортировано подписок: ${count}`);
  } catch (error) {
    toast(error.message || 'Не удалось импортировать файл', 'error');
  } finally {
    els.importFile.value = '';
  }
});

window.addEventListener('hashchange', () => {
  render();
  window.scrollTo({ top: 0 });
});

/* ---------- Запуск ---------- */

async function start() {
  await Promise.all([refreshNotificationPermission(), refreshExactAlarmStatus()]);

  store.subscribe(() => {
    render();
    scheduleReminderSync();
  });

  render();
  checkReminders();
  refreshRatesIfNeeded();
  setInterval(checkReminders, 30 * 60 * 1000);
}

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') return;

  await Promise.all([refreshNotificationPermission(), refreshExactAlarmStatus()]);
  render();
  scheduleReminderSync();
  refreshRatesIfNeeded();
});

start();
