import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { usersFileName, usersWorkbook } from '../shared/usersWorkbook.js';
import { buildXlsx, colName, sheetName } from '../shared/xlsx.js';

const sheetXml = (bytes: Uint8Array, n: number) => strFromU8(unzipSync(bytes)[`xl/worksheets/sheet${n}.xml`]);

describe('xlsx writer', () => {
  it('names columns and sheets the way Excel expects', () => {
    expect([colName(0), colName(25), colName(26), colName(27), colName(701)]).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ']);
    expect(sheetName('Sales: [north]/south?')).toBe('Sales   north  south');
    expect(sheetName('x'.repeat(40))).toHaveLength(31);
  });

  it('writes a zip with workbook, styles and one XML file per sheet', () => {
    const bytes = buildXlsx([
      { name: 'One', rows: [[{ v: 'Head & <co>', s: 'head' }], ['text', 12.5, null]] },
      { name: 'One', rows: [[1]] },
    ]);
    const files = unzipSync(bytes);
    expect(Object.keys(files).sort()).toEqual([
      '[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml',
      'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml',
    ]);
    const wb = strFromU8(files['xl/workbook.xml']);
    expect(wb).toContain('name="One"');
    expect(wb).toContain('name="One 2"'); // duplicate sheet names are made unique
    const s1 = sheetXml(bytes, 1);
    expect(s1).toContain('<c r="A1" s="3" t="inlineStr"><is><t xml:space="preserve">Head &amp; &lt;co&gt;</t></is></c>');
    expect(s1).toContain('<c r="B2"><v>12.5</v></c>');
    expect(s1).not.toContain('r="C2"'); // empty cells are left out
  });
});

describe('Users workbook', () => {
  const users = [
    { id: 'u1', email: 'head@x.test', name: 'Head Office', role: 'admin' as const, isActive: true, createdAt: '2026-11-01T03:00:00Z', storeCodes: [] },
    { id: 'u2', email: 'dara@x.test', name: 'Dara', role: 'franchisee' as const, isActive: true, createdAt: '2026-11-05T03:00:00Z', storeCodes: ['F001', 'F002'] },
    { id: 'u3', email: 'sok@x.test', name: 'Sok', role: 'franchisee' as const, isActive: false, createdAt: '2026-11-06T03:00:00Z', storeCodes: ['F001'] },
  ];
  const stores = [
    { code: 'F001', name: 'Riverside', location: null, isActive: true },
    { code: 'F002', name: 'Toul Kork', location: null, isActive: true },
    { code: 'F003', name: 'Siem Reap', location: null, isActive: false },
  ];
  const sheets = usersWorkbook({ users, stores, createdAt: new Date('2026-12-10T05:00:00Z') });
  const [u, access] = sheets;
  const cell = (c: unknown) => (c && typeof c === 'object' && 'v' in c ? (c as { v: unknown }).v : c);
  const rowOf = (rows: unknown[][], first: string) => rows.find((r) => cell(r[0]) === first)!.map(cell);

  it('lists every user with role, status, stores and the day they were added', () => {
    expect(sheets.map((x) => x.name)).toEqual(['Users', 'Store access']);
    expect(cell(u.rows[1][0])).toBe('3 users · 2 active · 1 turned off');
    expect(rowOf(u.rows, 'Head Office')).toEqual(['Head Office', 'head@x.test', 'Admin', 'Active', 'All', 'All stores', '1 Nov 2026']);
    expect(rowOf(u.rows, 'Dara')).toEqual(['Dara', 'dara@x.test', 'Franchisee', 'Active', 2, 'F001, F002', '5 Nov 2026']);
  });

  it('lists who can see each store', () => {
    expect(rowOf(access.rows, 'F001')).toEqual(['F001', 'Riverside', 'Active', 1, 'Dara, Sok (turned off)']);
    expect(rowOf(access.rows, 'F003')).toEqual(['F003', 'Siem Reap', 'Turned off', 0, 'None']);
  });

  it('builds a file that unzips', () => {
    const files = unzipSync(buildXlsx(sheets));
    expect(strFromU8(files['xl/workbook.xml'])).toContain('name="Users"');
    expect(usersFileName('2026-12-10')).toBe('users-2026-12-10.xlsx');
  });
});
