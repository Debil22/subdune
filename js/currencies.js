/** Поддерживаемые валюты. */

export const CURRENCIES = {
  RUB: { code: 'RUB', label: 'российский рубль', symbol: '₽' },
  USD: { code: 'USD', label: 'доллар США', symbol: '$' },
  EUR: { code: 'EUR', label: 'евро', symbol: '€' },
  KZT: { code: 'KZT', label: 'тенге', symbol: '₸' },
  BYN: { code: 'BYN', label: 'белорусский рубль', symbol: 'Br' },
  UAH: { code: 'UAH', label: 'гривна', symbol: '₴' },
  GEL: { code: 'GEL', label: 'лари', symbol: '₾' },
  AMD: { code: 'AMD', label: 'драм', symbol: '֏' },
  TRY: { code: 'TRY', label: 'лира', symbol: '₺' },
};

export const CURRENCY_CODES = Object.keys(CURRENCIES);

export function isSupportedCurrency(code) {
  return Object.prototype.hasOwnProperty.call(CURRENCIES, code);
}

export function currencyMeta(code) {
  return CURRENCIES[code] || CURRENCIES.RUB;
}

export function currencyOptionLabel(code) {
  const currency = currencyMeta(code);
  return `${currency.symbol} — ${currency.label}`;
}
