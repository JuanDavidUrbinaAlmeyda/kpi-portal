import { Button, Panel } from '../plano/index.ts';
import { useWords } from '../words.ts';

export function Failed({ code, onRetry, action }: { code: string; onRetry: () => void; action?: string | undefined }) {
  const { t, error } = useWords();
  return (
    <Panel className="p-6">
      <p role="alert">{error(code)}</p>
      <Button look="primary" className="mt-4" onClick={onRetry}>
        {action ?? t.tryAgain}
      </Button>
    </Panel>
  );
}

/** The shape of the page while its first figures arrive. */
export function Waiting() {
  const { t } = useWords();
  return (
    <div role="status" className="grid gap-6 lg:grid-cols-3">
      <span className="sr-only">{t.opening}</span>
      <Panel className="h-80 lg:col-span-2" />
      <Panel className="h-80" />
    </div>
  );
}
