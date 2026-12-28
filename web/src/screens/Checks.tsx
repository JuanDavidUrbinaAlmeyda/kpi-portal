import { Check, RotateCw, X } from 'lucide-react';
import { useState } from 'react';
import { api, ApiError, type CheckResult, type Run } from '../api.ts';
import { Failed, Waiting } from '../parts/states.tsx';
import { Button, DataTable, Notice, PageBand, PageBody, Panel, StageTrack, Tag } from '../plano/index.ts';
import { useLoad, usePortal } from '../portal.ts';
import { useWords } from '../words.ts';

function useCheck() {
  const { session } = usePortal();
  const all = session.areas.flatMap((a) => a.checks);
  return (result: CheckResult) => ({ ...result, ...all.find((c) => c.id === result.check_id)! });
}

function Side({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 flex-1 px-5 py-4 max-sm:flex max-sm:basis-full max-sm:items-baseline max-sm:justify-between max-sm:gap-4 not-first:border-line max-sm:not-first:border-t sm:not-first:border-l sm:px-6">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="wide figures text-2xl leading-tight max-sm:text-xl sm:mt-1">{value}</dd>
    </div>
  );
}

/** A figure that doesn't match, with the records that explain the difference. */
function Differs({ result }: { result: CheckResult }) {
  const { t, say, word, format } = useWords();
  const check = useCheck()(result);
  const show = (n: number | null) => (n === null ? t.notCounted : format.value(n, check.unit));
  const onlyReport = check.records.every((r) => r.portal === null);
  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5 sm:p-6">
        <div>
          <h2 className="wide text-xl leading-tight">{say(check.name)}</h2>
          <p className="mt-1.5 text-sm text-ink-soft">{say(check.report_name)}</p>
        </div>
        <Tag tone="bad" icon={<X size={14} aria-hidden />}>
          {t.differs}
        </Tag>
      </div>
      <dl className="flex flex-wrap border-y border-line">
        <Side label={t.portal} value={format.value(check.portal_value, check.unit)} />
        <Side label={t.sourceReport} value={format.value(check.report_value, check.unit)} />
        <Side label={t.difference} value={format.value(Math.abs(check.report_value - check.portal_value), check.unit)} />
      </dl>
      <div className="p-5 sm:p-6">
        <h3 className="font-semibold">{t.cause(check.records.length)}</h3>
        <p className="mt-1 mb-4 max-w-[68ch] text-sm text-ink-soft">{onlyReport ? t.onlyInReport : t.otherDifference}</p>
        <DataTable
          caption={t.cause(check.records.length)}
          rows={check.records}
          rowKey={(r) => r.id}
          columns={[
            { id: 'id', label: t.record, cell: (r) => <span className="font-mono whitespace-nowrap">{r.id}</span> },
            ...(check.note_words ? [{ id: 'note', label: t.status, cell: (r: CheckResult['records'][number]) => word(check.note_words, r.note) }] : []),
            { id: 'report', label: t.inReport, number: true, cell: (r) => show(r.report) },
            { id: 'portal', label: t.inPortal, number: true, cell: (r) => show(r.portal) },
          ]}
        />
      </div>
    </Panel>
  );
}

function Results({ run }: { run: Run }) {
  const { t, say, word, format } = useWords();
  const find = useCheck();
  const differ = run.checks.filter((c) => c.records.length);
  const same = run.checks.filter((c) => !c.records.length);
  const sum = (key: 'rows_read' | 'rows_repeated' | 'rows_repaired' | 'rows_set_aside' | 'rows_loaded') => run.sources.reduce((n, s) => n + s[key], 0);
  // The subtotals of the workbook are one line, so they don't hide the rows that need a person.
  const aside = Object.values(Object.groupBy(run.issues, (i) => `${i.source} ${i.reason} ${i.reason === 'subtotal' ? '' : i.position}`)).map((group) => ({ ...group![0]!, count: group!.length }));
  const fileOf = (source: string) => run.sources.find((s) => s.source === source)?.file;
  return (
    <>
      <Panel className="px-2 py-6 sm:px-6">
        <StageTrack
          label={t.steps}
          stages={[
            { label: t.read, value: format.number(sum('rows_read')), state: 'done', note: t.repeated(sum('rows_repeated')) },
            { label: t.repaired, value: format.number(sum('rows_repaired')), state: 'done', note: t.ofRead },
            { label: t.loadedRows, value: format.number(sum('rows_loaded')), state: 'done', note: t.setAside(sum('rows_set_aside')) },
            { label: t.matching, value: `${same.length}/${run.checks.length}`, state: differ.length ? 'now' : 'done' },
          ]}
        />
      </Panel>
      {differ.map((c) => (
        <Differs key={c.check_id} result={c} />
      ))}
      <div className="grid items-start gap-6 lg:grid-cols-[4fr_5fr]">
        {same.length > 0 && (
          <Panel className="p-5 sm:p-6">
            <h2 className="wide mb-3 text-lg leading-tight">{t.otherChecks}</h2>
            <ul className="divide-y divide-line">
              {same.map(find).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5">
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold">{say(c.name)}</p>
                    <p className="text-ink-soft">{say(c.report_name)}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="figures text-sm font-semibold">{format.value(c.portal_value, c.unit)}</span>
                    <Tag tone="good" icon={<Check size={14} aria-hidden />}>
                      {t.matches}
                    </Tag>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel className="min-w-0 p-5 sm:p-6">
          <h2 className="wide mb-4 text-lg leading-tight">{t.sources}</h2>
          <DataTable
            caption={t.sources}
            rows={run.sources}
            rowKey={(s) => s.source}
            columns={[
              { id: 'file', label: t.file, cell: (s) => <span className="font-mono whitespace-nowrap">{s.file}</span> },
              { id: 'read', label: t.readShort, number: true, cell: (s) => format.number(s.rows_read) },
              { id: 'repeated', label: t.repeatedRows, number: true, cell: (s) => format.number(s.rows_repeated) },
              { id: 'aside', label: t.asideRows, number: true, cell: (s) => format.number(s.rows_set_aside) },
              { id: 'loaded', label: t.loadedRows, number: true, cell: (s) => format.number(s.rows_loaded) },
            ]}
          />
        </Panel>
      </div>
      {run.issues.length > 0 && (
        <Panel className="p-5 sm:p-6">
          <h2 className="wide text-lg leading-tight">{t.aside}</h2>
          <p className="mt-1.5 mb-4 text-sm text-ink-soft">{t.asideNote}</p>
          <DataTable
            caption={t.aside}
            rows={aside}
            rowKey={(i) => `${i.source}-${i.position}`}
            columns={[
              { id: 'ref', label: t.row, cell: (i) => <span className="font-mono whitespace-nowrap">{i.ref}</span> },
              { id: 'reason', label: t.reason, cell: (i) => word('reason', i.reason) },
              { id: 'found', label: t.found, cell: (i) => (i.count > 1 ? t.rows(i.count) : i.detail || '–') },
              { id: 'file', label: t.file, cell: (i) => <span className="font-mono whitespace-nowrap text-ink-soft">{fileOf(i.source)}</span> },
            ]}
          />
        </Panel>
      )}
    </>
  );
}

export function Checks() {
  const { t, format, error: say } = useWords();
  const { session, onSignedOut } = usePortal();
  const { data: run, error, retry, setData } = useLoad('checks', api.latestRun);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<'done' | string | null>(null);

  const start = async () => {
    setBusy(true);
    setAnswer(null);
    try {
      setData(await api.run());
      setAnswer('done');
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'server';
      if (code === 'signed_out') onSignedOut();
      setAnswer(code);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageBand
        title={t.checksTitle}
        meta={run ? t.checksMeta(format.moment(run.finished_at), t.triggers[run.trigger]) : ' '}
        aside={
          session.user.can_run && (
            <Button disabled={busy || !run} onClick={() => void start()}>
              <RotateCw size={18} aria-hidden className={busy ? 'animate-spin' : ''} /> {busy ? t.running : t.runNow}
            </Button>
          )
        }
      />
      <PageBody className="space-y-6">
        <div aria-live="polite" className="empty:hidden">
          {answer && <Notice tone={answer === 'done' ? 'good' : 'bad'}>{answer === 'done' ? t.ranAgain : say(answer)}</Notice>}
        </div>
        {error ? <Failed code={error} onRetry={retry} /> : run ? <Results run={run} /> : <Waiting />}
      </PageBody>
    </>
  );
}
