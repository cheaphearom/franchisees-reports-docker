// Made-up billing data for `npm run demo`: receipts with payments and items, shaped like the office tables.
import type { ItemRow, Page, TenderTotal, TransactionRow } from '../../shared/billing.js';
import { daysBetween } from '../reports/dates.js';
import type { BillingPageQuery, BillingQuery, BillingSource } from './types.js';

function rand(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) % 10_000) / 10_000;
}
const pick = <T,>(r: () => number, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
const r2 = (n: number) => Math.round(n * 100) / 100;

const MENU = [
  ['10001', 'COFFEE', 'HOT-DRINK', 2.5], ['10002', 'COFFEE', 'ICED-DRINK', 2.9], ['10010', 'COFFEE', 'ICED-DRINK', 3.4],
  ['20001', 'TEA', 'ICED-DRINK', 2.75], ['20005', 'TEA', 'HOT-DRINK', 2.25], ['30002', 'BAKERY', 'FOOD', 1.95],
  ['30008', 'BAKERY', 'FOOD', 2.6], ['40001', 'FOOD', 'FOOD', 4.5], ['40004', 'FOOD', 'FOOD', 5.25], ['50001', 'MERCH', 'RETAIL', 9.9],
] as const;

const SALES_TYPES = [['DINE-IN', 35], ['TAKE-AWAY', 25], ['DELIVERY', 18], ['PICKUP', 12], ['SELF DINEIN', 5], ['TOPUP', 5]] as const;
const TENDERS: Record<string, readonly string[]> = {
  DELIVERY: ['Grab', 'Grab', 'Food Panda', 'Wownow', 'Eget'],
  PICKUP: ['ABA Brown App', 'CND Brown App', 'Brown Balance', 'Brown Point'],
  TOPUP: ['Cash USD', 'ABA QR USD', 'Cash KHR'],
  other: ['Cash USD', 'Cash USD', 'Cash KHR', 'ABA QR USD', 'ABA QR USD', 'ABA Bank Card', 'Acleda QR', 'Brown Balance', 'Voucher', 'Wingmall'],
};

interface Receipt { payments: TransactionRow[]; items: ItemRow[]; discount: number }

const cache = new Map<string, Receipt[]>();
function receipts(store: string, date: string): Receipt[] {
  const key = store + date;
  const hit = cache.get(key);
  if (hit) return hit;
  const r = rand(key);
  const out: Receipt[] = [];
  const n = 45 + Math.floor(r() * 30);
  let txn = 1;
  for (let i = 1; i <= n; i++) {
    let x = r() * 100;
    const salesType = SALES_TYPES.find(([, w]) => (x -= w) < 0)?.[0] ?? 'DINE-IN';
    const topup = salesType === 'TOPUP';
    const time = `${String(7 + Math.floor((i / n) * 13)).padStart(2, '0')}:${String(Math.floor(r() * 60)).padStart(2, '0')}:${String(Math.floor(r() * 60)).padStart(2, '0')}`;
    const receipt = `${store}${topup ? 'NS' : 'PF'}001${date.replaceAll('-', '').slice(2)}${String(i).padStart(4, '0')}`;
    const items: ItemRow[] = [];
    let total = 0;
    if (topup) {
      total = pick(r, [5, 10, 20, 50]);
    } else {
      for (let k = 0, m = 1 + Math.floor(r() * 3); k < m; k++) {
        const [itemNo, category, product, price] = pick(r, MENU);
        const discountPct = r() < 0.15 ? pick(r, [10, 20, 50]) : 0;
        const discountAmount = r2((price * discountPct) / 100);
        const net = r2(price - discountAmount);
        total = r2(total + net);
        items.push({ store, terminal: `${store}PF001`, receipt, itemNo, category, product, unitPrice: price, netPrice: net, quantity: -1, discountPct, discountAmount, date, time, total: net });
      }
    }
    const tenders = TENDERS[salesType === 'SELF DINEIN' || salesType === 'DINE-IN' || salesType === 'TAKE-AWAY' ? 'other' : salesType];
    // Now and then a receipt is paid with two tenders.
    const split = !topup && total > 5 && r() < 0.1;
    const parts = split ? [r2(total * 0.6), r2(total - r2(total * 0.6))] : [total];
    const payments = parts.map((amount): TransactionRow => {
      const tenderType = pick(r, tenders);
      const khr = tenderType.includes('KHR');
      return {
        transactionNo: txn++, store, receipt, date, time, tenderType, amount,
        currency: khr ? 'KHR' : 'USD', amountInCurrency: khr ? Math.round(amount * 4100) : amount,
        salesType, serviceFlow: topup ? null : salesType === 'DELIVERY' ? 'DELIVERY' : salesType === 'PICKUP' ? 'APP ORDER' : 'COUNTER',
        txnType: topup ? 'TOPUP' : 'SALE',
      };
    });
    out.push({ payments, items, discount: r2(items.reduce((s, it) => s + it.discountAmount, 0)) });
  }
  cache.set(key, out);
  return out;
}

function all(q: BillingQuery, stores: string[]) {
  const codes = q.stores ?? stores;
  return codes.flatMap((s) => daysBetween(q.from, q.to).flatMap((d) => receipts(s, d)));
}

function page<T>(rows: T[], q: BillingPageQuery): Page<T> {
  const start = (q.page - 1) * q.pageSize;
  const data = rows.slice(start, start + q.pageSize);
  return { from: q.from, to: q.to, page: q.page, pageSize: q.pageSize, count: data.length, hasMore: rows.length > start + q.pageSize, data };
}

const has = (s: string, search: string) => !search || s.toLowerCase().includes(search.toLowerCase());

export function demoBilling(storeCodes: string[], delay: () => Promise<unknown> = async () => {}): BillingSource {
  return {
    name: 'demo',
    async tenderTotals(q) {
      await delay();
      const m = new Map<string, TenderTotal>();
      for (const rc of all(q, storeCodes)) {
        const paid = rc.payments.reduce((s, p) => s + p.amount, 0);
        for (const p of rc.payments) {
          const k = `${p.tenderType}|${p.salesType}|${p.txnType}`;
          const t = m.get(k) ?? { tenderType: p.tenderType, salesType: p.salesType, txnType: p.txnType, payments: 0, amount: 0, discount: 0 };
          t.payments++;
          t.amount = r2(t.amount + p.amount);
          // The receipt's discount, shared out over its payments by amount paid.
          t.discount = r2(t.discount + (paid ? (rc.discount * p.amount) / paid : 0));
          m.set(k, t);
        }
      }
      return [...m.values()];
    },
    async transactions(q) {
      await delay();
      const rows = all(q, storeCodes).flatMap((x) => x.payments).filter((p) => has(`${p.receipt} ${p.transactionNo}`, q.search));
      return page(rows.sort((a, b) => `${a.date}${a.time}${a.receipt}`.localeCompare(`${b.date}${b.time}${b.receipt}`)), q);
    },
    async items(q) {
      await delay();
      const rows = all(q, storeCodes).flatMap((x) => x.items).filter((i) => has(`${i.receipt} ${i.itemNo}`, q.search));
      return page(rows.sort((a, b) => `${a.date}${a.time}${a.receipt}`.localeCompare(`${b.date}${b.time}${b.receipt}`)), q);
    },
  };
}
