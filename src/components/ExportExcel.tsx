import { FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { Button, Spinner } from './ui';

/** Busy flag and last error of an "Export to Excel" click. */
export function useExcelExport() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, run };
}

export function ExportExcelButton({ busy, disabled, onClick, title }: { busy: boolean; disabled?: boolean; onClick: () => void; title: string }) {
  return (
    <Button variant="outline" onClick={onClick} disabled={disabled || busy} title={title}>
      {busy ? <Spinner size={16} /> : <FileSpreadsheet size={16} className="text-green-700 dark:text-green-400" />}
      {busy ? 'Preparing…' : 'Export to Excel'}
    </Button>
  );
}
