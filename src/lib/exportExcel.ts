// "Export to Excel" on the report and Users pages. Loaded only when someone clicks the button.
import { usersFileName, usersWorkbook, type UsersExport } from '../../shared/usersWorkbook';
import { buildXlsx, type Sheet } from '../../shared/xlsx';

/** Builds the .xlsx file and makes the browser save it. */
export function downloadXlsx(fileName: string, sheets: Sheet[]) {
  const blob = new Blob([buildXlsx(sheets) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportUsers(u: UsersExport, date: string) {
  downloadXlsx(usersFileName(date), usersWorkbook(u));
}

export async function exportBilling(fileName: string, sheets: Sheet[]) {
  downloadXlsx(fileName, sheets);
}
