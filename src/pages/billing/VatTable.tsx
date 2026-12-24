import type { VatLine } from '../../../shared/billing';
import { Table, Td, Th } from '@/components/ui';
import { cn, formatInt, formatMoney } from '@/lib/utils';

const money = (n: number | null) => (n === null ? '–' : formatMoney(n));

export type VatRow =
  | { kind: 'line' | 'total' | 'grand' | 'muted'; line: VatLine; share?: number }
  | { kind: 'group'; label: string };

/** The table on Sheets 1 and 2: payments, (discount,) amount incl. VAT, VAT 10% and amount excl. VAT. */
export function VatTable({ first, rows, showShare, showDiscount }: { first: string; rows: VatRow[]; showShare?: boolean; showDiscount?: boolean }) {
  const cols = 5 + (showShare ? 1 : 0) + (showDiscount ? 1 : 0);
  return (
    <Table>
      <thead>
        <tr>
          <Th>{first}</Th>
          <Th className="text-right">Payments</Th>
          {showDiscount && <Th className="text-right" title="Each receipt's discount, shared out over its payments by amount paid">Discount</Th>}
          <Th className="text-right">Net amount incl. VAT</Th>
          <Th className="text-right">VAT 10%</Th>
          <Th className="text-right">Net amount excl. VAT</Th>
          {showShare && <Th className="w-40">Share of sales</Th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, k) => {
          if (r.kind === 'group') {
            return <tr key={k}><Td colSpan={cols} className="bg-page pt-4 text-xs font-bold uppercase tracking-wider text-ink">{r.label}</Td></tr>;
          }
          const l = r.line;
          const strong = r.kind === 'total' || r.kind === 'grand';
          return (
            <tr key={k} className={cn(r.kind === 'total' && 'bg-ink/5 font-semibold', r.kind === 'grand' && 'bg-ink/10 font-bold', r.kind === 'muted' && 'text-slate-500')}>
              <Td className={cn(!strong && r.kind !== 'muted' && 'pl-6')}>{l.label}</Td>
              <Td className="text-right tabular-nums">{formatInt(l.payments)}</Td>
              {showDiscount && <Td className="text-right tabular-nums text-rose-700 dark:text-rose-300">{l.discount ? formatMoney(l.discount) : '–'}</Td>}
              <Td className="text-right tabular-nums">{formatMoney(l.incl)}</Td>
              <Td className="text-right tabular-nums">{money(l.vat)}</Td>
              <Td className="text-right tabular-nums">{money(l.excl)}</Td>
              {showShare && (
                <Td>
                  {r.share !== undefined && (
                    <span className="flex items-center gap-2">
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-ink" style={{ width: `${Math.max(0, Math.min(100, r.share * 100))}%` }} /></span>
                      <span className="w-10 text-right text-xs tabular-nums text-slate-500">{Math.round(r.share * 100)}%</span>
                    </span>
                  )}
                </Td>
              )}
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
