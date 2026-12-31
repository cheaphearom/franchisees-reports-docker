import { describe, expect, it } from 'vitest';
import { collectionOf, grossOf, salesTypeOf, salesTypeSummary, tenderSummary, type TenderTotal } from '../shared/billing.js';
import { billingFileName, itemsWorkbook, salesTypeWorkbook, tenderWorkbook, transactionsWorkbook } from '../shared/billingWorkbook.js';
import { buildXlsx } from '../shared/xlsx.js';

const t = (tenderType: string, amount: number, salesType: string | null = 'DINE-IN', txnType: string | null = 'SALE', payments = 1, discount = 0): TenderTotal => ({ tenderType, salesType, txnType, payments, amount, discount });

const rows = [
  t('Cash KHR', 110, 'DINE-IN', 'SALE', 1, 4.5),
  t('Brown Point', 22, 'PICKUP'),
  t('Cash USD', 55, 'SELF DINEIN', 'SALE', 2),
  t('Grab', 33, 'DELIVERY', 'SALE', 1, 1.25),
  t('Cash USD', 50, 'TOPUP', 'TOPUP'),
  t('Mystery Pay', 11, 'TAKE-AWAY'),
];

describe('billing rules', () => {
  it('maps tenders to who collects and register sales types to the sheet', () => {
    expect(collectionOf('cash khr')).toBe('Company');
    expect(collectionOf('Grab')).toBe('Individual');
    expect(collectionOf('Mystery Pay')).toBe('Not set');
    expect(salesTypeOf('SELF DINEIN')).toBe('DINE-IN');
    expect(salesTypeOf('Delivery')).toBe('DELIVERY PARTNER');
    expect(salesTypeOf('PICKUP')).toBe('BROWN APP');
    expect(salesTypeOf(null)).toBe('NO SALES TYPE');
    expect(salesTypeOf('NEG ADJ')).toBe('NEG ADJ');
  });

  it('Sheet 1: one list of tenders with discount, VAT ÷ 11, Brown Point all discount and no VAT, top-ups left out', () => {
    const s = tenderSummary(rows);
    // Company tenders first, then Individual, then unknown ones by name.
    expect(s.lines.map((l) => [l.label, l.payments, l.discount, l.incl, l.vat, l.excl])).toEqual([
      ['Cash KHR', 1, 4.5, 110, 10, 100],
      ['Brown Point', 1, 22, 22, null, null],
      ['Cash USD', 2, 0, 55, 5, 50],
      ['Grab', 1, 1.25, 33, 3, 30],
      ['Mystery Pay', 1, 0, 11, 1, 10],
    ]);
    expect(s.grandTotal).toMatchObject({ payments: 6, discount: 27.75, incl: 231, vat: 19, excl: 190 });
    // Brown Point: gross sale = discount, so it adds nothing to net sales; totals still add up.
    expect(grossOf(s.lines[1])).toBe(22);
    expect(grossOf(s.grandTotal)).toBe(236.75);
    expect(grossOf(s.grandTotal) - (s.grandTotal.discount ?? 0) - (s.grandTotal.vat ?? 0)).toBeCloseTo(s.grandTotal.excl ?? 0, 2);
    expect(s.topups).toEqual({ payments: 1, amount: 50 });
  });

  it('Sheet 2: VAT on every sale (Brown Point too), top-ups apart with no VAT, in the grand total incl. VAT', () => {
    const s = salesTypeSummary(rows);
    expect(s.lines.map((l) => [l.label, l.incl])).toEqual([['BROWN APP', 22], ['DELIVERY PARTNER', 33], ['DINE-IN', 165], ['TAKE-AWAY', 11]]);
    expect(s.total).toMatchObject({ incl: 231, vat: 21, excl: 210 });
    expect(s.topup).toMatchObject({ payments: 1, incl: 50, vat: null, excl: null });
    expect(s.grandTotal).toMatchObject({ payments: 7, incl: 281, vat: 21, excl: 210 });
  });

  it('builds the four Excel files', () => {
    const info = { from: '2026-10-25', to: '2026-11-25', createdAt: new Date('2026-12-01T10:00:00Z') };
    const txn = { transactionNo: 1, store: 'F001', receipt: 'F001PF001', date: '2026-11-01', time: '08:00:00', tenderType: 'Grab', amount: 5, currency: 'USD', amountInCurrency: 5, salesType: 'DELIVERY', serviceFlow: null, txnType: 'SALE' };
    const item = { store: 'F001', terminal: 'F001PF001', receipt: 'F001PF001', itemNo: '10001', category: 'COFFEE', product: 'ICED', unitPrice: 2.5, netPrice: 2.5, quantity: -1, discountPct: 0, discountAmount: 0, date: '2026-11-01', time: '08:00:00', total: 2.5 };
    for (const sheets of [tenderWorkbook(rows, info), salesTypeWorkbook(rows, info), transactionsWorkbook([txn], info), itemsWorkbook([item], info)]) {
      expect(buildXlsx(sheets).length).toBeGreaterThan(1000);
    }
    expect(transactionsWorkbook([txn], info)[0].rows.at(-1)).toContain('DELIVERY PARTNER');
    expect(billingFileName('items', '2026-10-25', '2026-11-25')).toBe('items-2026-10-25-to-2026-11-25.xlsx');
  });
});
