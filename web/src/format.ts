import type { Unit } from './api.ts';
import type { Language } from './plano/index.ts';

/** Figures are always written in full. Every format goes through here, so a screen never mixes two. */
export function makeFormat(language: Language) {
  const locale = language === 'es' ? 'es-CO' : 'en-US';
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const percent = new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const month = (n: number, width: 'short' | 'long' = 'short') => new Date(Date.UTC(2026, n - 1, 15)).toLocaleDateString(locale, { month: width, timeZone: 'UTC' }).replace('.', '');
  const value = (n: number | null, unit: Unit): string => {
    if (n === null) return '–';
    if (unit === 'money') return money.format(n);
    if (unit === 'percent') return percent.format(n);
    if (unit === 'decimal') return decimal.format(n);
    if (unit === 'month') return month(n, 'long');
    return number.format(n);
  };
  return {
    value,
    month,
    number: (n: number) => number.format(n),
    /** A day without a time, like the cut-off date. */
    day: (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    moment: (iso: string) => new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }),
  };
}
export type Format = ReturnType<typeof makeFormat>;

/** Adds each month to the ones before it. */
export function running(values: (number | null)[]): number[] {
  let sum = 0;
  return values.map((v) => (sum += v ?? 0));
}
