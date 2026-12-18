import { describe, expect, it } from 'vitest';
import { collectionOf, salesTypeOf, salesTypeSummary, tenderSummary, type TenderTotal } from '../shared/billing.js';
import { billingFileName, itemsWorkbook, salesTypeWorkbook, tenderWorkbook, transactionsWorkbook } from '../shared/billingWorkbook.js';
import { buildXlsx } from '../shared/xlsx.js';

const t = (tenderType: string, amount: number, salesType: string | null = 'DINE-IN', txnType: string | null = 'SALE', payments = 1): TenderTotal => ({ tenderType, salesType, txnType, payments, amount });

const rows = [
  t('Cash KHR', 110),
  t('Brown Point', 22, 'PICKUP'),
  t('Cash USD', 55, 'SELF DINEIN', 'SALE', 2),
  t('Grab', 33, 'DELIVERY'),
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

  it('Sheet 1: VAT is ÷ 11, Brown Point has none, top-ups are left out, unknown tenders are flagged', () => {
    const s = tenderSummary(rows);
    const company = s.groups.find((g) => g.collection === 'Company')!;
    expect(company.lines.map((l) => [l.label, l.incl, l.vat, l.excl])).toEqual([['Cash KHR', 110, 10, 100], ['Brown Point', 22, null, null]]);
    expect(company.total).toMatchObject({ incl: 132, vat: 10, excl: 100 });
    const individual = s.groups.find((g) => g.collection === 'Individual')!;
    expect(individual.total).toMatchObject({ payments: 3, incl: 88, vat: 8, excl: 80 });
    expect(s.groups.find((g) => g.collection === 'Not set')!.lines[0].label).toBe('Mystery Pay');
    expect(s.grandTotal).toMatchObject({ incl: 231, vat: 19, excl: 190 });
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
