/** Форматирование чисел и денег. */

export function plural(count, one, few, many) {
  const n = Math.abs(Math.round(count)) % 100;
  const n1 = n % 10;
  if (n > 10 && n < 20) return many;
  if (n1 === 1) return one;
  if (n1 >= 2 && n1 <= 4) return few;
  return many;
}

export function formatNumber(value, { maximumFractionDigits = 0 } = {}) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits }).format(number);
}

export function formatMoney(amount, currency = 'RUB') {
  const value = Number(amount);
  const safe = Number.isFinite(value) ? value : 0;

  try {
    return new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: Number.isInteger(safe) ? 0 : 2,
    }).format(safe);
  } catch {
    return `${formatNumber(safe, { maximumFractionDigits: 2 })} ${currency}`;
  }
}
