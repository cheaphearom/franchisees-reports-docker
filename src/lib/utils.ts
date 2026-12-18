import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const formatMoney = (n: number) => money.format(n);
export const formatInt = (n: number) => n.toLocaleString('en-US');


/** Today in the browser's zone, as YYYY-MM-DD. The API checks dates in the report time zone. */
export function todayStr() {
  return new Intl.DateTimeFormat('en-CA').format(new Date());
}

export function addDays(d: string, n: number) {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
