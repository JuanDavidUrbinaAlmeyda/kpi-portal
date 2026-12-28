import { Sigma } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { api, type Area, type Indicator, type Row } from '../api.ts';
import { DataTable, Dialog, Facts, Panel } from '../plano/index.ts';
import { useLoad } from '../portal.ts';
import { useWords } from '../words.ts';

interface Source {
  area: Area;
  indicator: Indicator;
  rows: Row[];
  /** When the rows are the path of the figure, like its months, this is the indicator they come from. */
  detail?: Indicator | undefined;
}

function How({ area, indicator, rows, detail = indicator }: Source) {
  const { t, say, word, format } = useWords();
  const { data: run } = useLoad('run', api.latestRun);
  const file = run?.sources.find((s) => s.source === area.source)?.file ?? area.source;
  return (
    <div className="space-y-7">
      <p>{say(indicator.definition)}</p>
      <Facts
        items={[
          { label: t.responsible, value: indicator.owner },
          { label: t.source, value: <span className="font-mono">{file}</span> },
          { label: t.lastLoad, value: run ? format.moment(run.finished_at) : '–' },
        ]}
      />
      <section>
        <h3 className="mb-2 font-semibold">{t.query}</h3>
        <pre tabIndex={0} aria-label={t.query} className="overflow-x-auto rounded-control bg-canvas p-4 font-mono text-xs leading-relaxed">
          {indicator.sql.trim()}
        </pre>
        <p className="mt-2 text-sm text-ink-soft">{t.queryNote}</p>
      </section>
      <section>
        <h3 className="mb-2 font-semibold">{detail === indicator ? t.data : say(detail.name)}</h3>
        <DataTable
          caption={say(detail.name)}
          rows={rows}
          rowKey={(_, i) => String(i)}
          columns={detail.output.map((o) => ({
            id: o.name,
            label: say(o.label),
            number: o.type !== 'text' && o.type !== 'month',
            cell: (row: Row) => (o.type === 'text' ? word(o.words, row[o.name] ?? null) : format.value(row[o.name] as number | null, o.type)),
          }))}
        />
      </section>
    </div>
  );
}

/** Opens the drawer that takes a figure back to its source. */
export function HowButton({ area, indicator, rows, detail }: Source) {
  const { t, say } = useWords();
  const [open, setOpen] = useState(false);
  const name = say(indicator.name);
  return (
    <>
      <button type="button" aria-label={t.howOf(name)} title={t.how} onClick={() => setOpen(true)} className="-m-1.5 grid size-10 shrink-0 place-items-center rounded-control text-ink-soft transition-colors duration-150 hover:bg-accent-wash hover:text-accent">
        <Sigma size={18} aria-hidden />
      </button>
      <Dialog open={open} side="right-wide" title={name} onClose={() => setOpen(false)}>
        <How area={area} indicator={indicator} rows={rows} detail={detail} />
      </Dialog>
    </>
  );
}

/** A card with one indicator: its name, the way to its source, and the drawing. */
export function Card({ area, indicator, rows, detail, note, aside, className = '', children }: Source & { note?: ReactNode; aside?: ReactNode; className?: string; children: ReactNode }) {
  const { t, say } = useWords();
  return (
    <Panel className={`flex min-w-0 flex-col p-5 sm:p-6 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="wide text-lg leading-tight">{say(indicator.name)}</h2>
          {note && <div className="mt-1.5 text-sm text-ink-soft">{note}</div>}
        </div>
        <HowButton area={area} indicator={indicator} rows={rows} detail={detail} />
      </div>
      {aside && <div className="mb-4">{aside}</div>}
      {rows.length ? <div className="flex-1">{children}</div> : <p className="py-8 text-center text-sm text-ink-soft">{t.noData}</p>}
    </Panel>
  );
}
