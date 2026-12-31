// Billing reports (Sheets 1–4): the shared types and the rules that turn payment totals into the two summary sheets.
// The rules were worked out from the sample sheets. Change them here if head office's rules differ.

/** Payments added up by tender type and the receipt's sales type and type. */
export interface TenderTotal {
  tenderType: string;
  /** Sales type on the receipt's register row, as stored (e.g. "DELIVERY", "SELF DINEIN"); null when the receipt is not in the register */
  salesType: string | null;
  /** "SALE" or "TOPUP" from the register; null when unknown */
  txnType: string | null;
  payments: number;
  amount: number;
  /**
   * The receipts' discount, shared out over their payments by amount paid (an estimate when a receipt has
   * more than one tender). 0 when the source does not send it.
   */
  discount: number;
}

export interface TenderTotalsReport {
  from: string;
  to: string;
  data: TenderTotal[];
}

export interface TransactionRow {
  transactionNo: string | number;
  store: string;
  receipt: string;
  date: string;
  time: string;
  tenderType: string;
  amount: number;
  currency: string | null;
  amountInCurrency: number | null;
  salesType: string | null;
  serviceFlow: string | null;
  txnType: string | null;
}

export interface ItemRow {
  store: string;
  terminal: string;
  receipt: string;
  itemNo: string;
  category: string | null;
  product: string | null;
  unitPrice: number;
  netPrice: number;
  quantity: number;
  discountPct: number;
  discountAmount: number;
  date: string;
  time: string;
  total: number;
}

export interface Page<T> {
  from: string;
  to: string;
  page: number;
  pageSize: number;
  count: number;
  hasMore: boolean;
  data: T[];
}

export type Collection = 'Company' | 'Individual' | 'Not set';

export const BILLING_RULES = {
  /** Amounts include 10% VAT: VAT = amount ÷ 11 */
  vatDivisor: 11,
  /** Paid with points: no VAT on Sheet 1 (but counted in the incl. VAT totals) */
  noVatTenders: ['Brown Point'],
  /** Paid with loyalty points: on Sheet 1 the whole gross sale of these counts as discount. */
  pointsTenders: ['Brown Point'],
  /** Who collects the money for each tender type */
  company: ['Cash KHR', 'CND Brown App', 'ABA Brown App', 'Brown Balance', 'Brown Point', 'Voucher', 'KHR Tender Remove/Float'],
  individual: [
    'USD Tender Remove/Float', 'Cash USD', 'ABA USD Non', 'ABA QR USD', 'ABA Bank Card', 'Acleda QR', 'Acleda Bank Card',
    'Food Panda', 'Grab', 'Eget', 'Wownow', 'Wingmall',
  ],
  /** Register sales type -> sales type on Sheet 2 (others are shown as stored) */
  salesTypes: { DELIVERY: 'DELIVERY PARTNER', 'SELF DINEIN': 'DINE-IN', PICKUP: 'BROWN APP', TAKEAWAY: 'TAKE-AWAY', DINEIN: 'DINE-IN' } as Record<string, string>,
  /** Order of the sales types on Sheet 2 */
  salesTypeOrder: ['BROWN APP', 'DELIVERY PARTNER', 'DINE-IN', 'TAKE-AWAY'],
  /** Not a sale: no VAT, shown below the sales on Sheet 2 and left out of Sheet 1 */
  topup: 'TOPUP',
};

const norm = (s: string | null | undefined) => (s ?? '').trim().toUpperCase();
const round2 = (n: number) => Math.round(n * 100) / 100;

export function collectionOf(tender: string): Collection {
  const t = norm(tender);
  if (BILLING_RULES.company.some((x) => norm(x) === t)) return 'Company';
  if (BILLING_RULES.individual.some((x) => norm(x) === t)) return 'Individual';
  return 'Not set';
}

/** Sales type as on Sheet 2, e.g. "SELF DINEIN" -> "DINE-IN". */
export function salesTypeOf(raw: string | null | undefined): string {
  const s = norm(raw);
  if (!s) return 'NO SALES TYPE';
  return BILLING_RULES.salesTypes[s] ?? s;
}

export function isTopup(row: { txnType: string | null; salesType: string | null }) {
  return norm(row.txnType) === BILLING_RULES.topup || salesTypeOf(row.salesType) === BILLING_RULES.topup;
}

export const hasVat = (tender: string) => !BILLING_RULES.noVatTenders.some((x) => norm(x) === norm(tender));
export const isPoints = (tender: string) => BILLING_RULES.pointsTenders.some((x) => norm(x) === norm(tender));
export const vatOf = (incl: number) => round2(incl / BILLING_RULES.vatDivisor);

export interface VatLine {
  label: string;
  payments: number;
  incl: number;
  /** Discount on the receipts behind this line (Sheet 1 only); for points tenders, the whole gross sale */
  discount?: number;
  /** Gross sale, when it is not incl + discount (points tenders, and totals that hold one) */
  gross?: number;
  /** null: no VAT on this line (e.g. Brown Point, top-ups) */
  vat: number | null;
  excl: number | null;
}

interface Acc { payments: number; incl: number; vatBase: number; discount?: number }
const line = (label: string, a: Acc, vatApplies = true): VatLine => {
  const vat = vatApplies && a.vatBase !== 0 ? vatOf(a.vatBase) : vatApplies && a.incl !== 0 ? 0 : null;
  return { label, payments: a.payments, incl: round2(a.incl), ...(a.discount !== undefined && { discount: round2(a.discount) }), vat, excl: vat === null ? null : round2(a.vatBase - vat) };
};
const totalLine = (label: string, lines: VatLine[]): VatLine => {
  const incl = round2(lines.reduce((s, l) => s + l.incl, 0));
  const vat = round2(lines.reduce((s, l) => s + (l.vat ?? 0), 0));
  const excl = round2(lines.reduce((s, l) => s + (l.excl ?? 0), 0));
  const withDiscount = lines.some((l) => l.discount !== undefined);
  const discount = round2(lines.reduce((s, l) => s + (l.discount ?? 0), 0));
  const withGross = lines.some((l) => l.gross !== undefined);
  const gross = round2(lines.reduce((s, l) => s + grossOf(l), 0));
  return { label, payments: lines.reduce((s, l) => s + l.payments, 0), incl, ...(withDiscount && { discount }), ...(withGross && { gross }), vat, excl };
};

/** Gross sale = what was paid incl. VAT + the discount given. Gross − discount − VAT = net sales (excl. VAT). */
export const grossOf = (l: VatLine) => l.gross ?? round2(l.incl + (l.discount ?? 0));

/** A points tender (Brown Point): the gross sale is all discount, so it adds nothing to net sales. */
const asPoints = (l: VatLine): VatLine => {
  const gross = grossOf(l);
  return { ...l, gross, discount: gross };
};

export interface TenderSummary {
  /** One line per tender type, in the order of the Company and Individual lists, then any others by name */
  lines: VatLine[];
  grandTotal: VatLine;
  /** Top-up payments, left out of this sheet */
  topups: { payments: number; amount: number };
}

/** Sheet 1: sales by tender type, with the discount on each. VAT per line, so totals match the sample. */
export function tenderSummary(rows: TenderTotal[]): TenderSummary {
  const byTender = new Map<string, Acc>();
  const topups = { payments: 0, amount: 0 };
  for (const r of rows) {
    if (isTopup(r)) {
      topups.payments += r.payments;
      topups.amount = round2(topups.amount + r.amount);
      continue;
    }
    const a = byTender.get(r.tenderType) ?? { payments: 0, incl: 0, vatBase: 0, discount: 0 };
    a.payments += r.payments;
    a.incl += r.amount;
    a.discount = (a.discount ?? 0) + (r.discount ?? 0);
    if (hasVat(r.tenderType)) a.vatBase += r.amount;
    byTender.set(r.tenderType, a);
  }
  // Same order as the sample sheet (Company tenders, then Individual), then any others by name.
  const order = [...BILLING_RULES.company, ...BILLING_RULES.individual].map(norm);
  const rank = (t: string) => {
    const k = order.indexOf(norm(t));
    return k < 0 ? 999 : k;
  };
  const lines = [...byTender]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([t, a]) => (isPoints(t) ? asPoints(line(t, a, hasVat(t))) : line(t, a, hasVat(t))));
  return { lines, grandTotal: totalLine('GRAND TOTAL', lines), topups };
}

export interface SalesTypeSummary {
  lines: VatLine[];
  /** All sales (top-ups left out) */
  total: VatLine;
  /** Top-ups: not sales, no VAT */
  topup: VatLine;
  /** Sales and top-ups together, incl. VAT */
  grandTotal: VatLine;
}

/** Sheet 2: sales by sales type, then top-ups (not sales, no VAT) and the grand total. */
export function salesTypeSummary(rows: TenderTotal[]): SalesTypeSummary {
  const byType = new Map<string, Acc>();
  const top: Acc = { payments: 0, incl: 0, vatBase: 0 };
  for (const r of rows) {
    if (isTopup(r)) {
      top.payments += r.payments;
      top.incl += r.amount;
      continue;
    }
    const t = salesTypeOf(r.salesType);
    const a = byType.get(t) ?? { payments: 0, incl: 0, vatBase: 0 };
    a.payments += r.payments;
    a.incl += r.amount;
    a.vatBase += r.amount; // Sheet 2 takes VAT on every sale, Brown Point included (as in the sample).
    byType.set(t, a);
  }
  const order = BILLING_RULES.salesTypeOrder;
  const names = [...new Set([...order, ...byType.keys()])].sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.localeCompare(b);
  });
  const lines = names.map((n) => line(n, byType.get(n) ?? { payments: 0, incl: 0, vatBase: 0 }));
  const total = totalLine('Total sales', lines);
  const topup = { ...line('TOPUP (not sales)', top, false), vat: null, excl: null };
  const grandTotal: VatLine = { label: 'GRAND TOTAL', payments: total.payments + topup.payments, incl: round2(total.incl + topup.incl), vat: total.vat, excl: total.excl };
  return { lines, total, topup, grandTotal };
}
