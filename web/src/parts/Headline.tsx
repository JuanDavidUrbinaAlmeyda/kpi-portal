import { Check, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Area, Headline as Result, Indicator, Row } from '../api.ts';
import { Figure, Meter, Panel, Sparkline, Tag } from '../plano/index.ts';
import { useWords } from '../words.ts';
import { HowButton } from './Card.tsx';

export function TargetTag({ on }: { on: boolean | null }) {
  const { t } = useWords();
  if (on === null) return null;
  return on ? (
    <Tag tone="good" icon={<Check size={14} aria-hidden />}>
      {t.onTarget}
    </Tag>
  ) : (
    <Tag tone="bad" icon={<TriangleAlert size={14} aria-hidden />}>
      {t.offTarget}
    </Tag>
  );
}

/** "Target" or "Limit", and "to date" when the year isn't over and the goal grows with it. */
export function useTargetName() {
  const { t } = useWords();
  return (indicator: Indicator, year: number, target: number | null) => {
    const partial = target !== null && target !== indicator.target[year];
    return indicator.better === 'down' ? (partial ? t.limitToDate : t.limit) : partial ? t.targetToDate : t.target;
  };
}

export function AgainstTarget({ indicator, result, year }: { indicator: Indicator; result: Result; year: number }) {
  const { t, format } = useWords();
  const nameOf = useTargetName();
  if (result.value === null) return <p className="text-sm text-ink-soft">{t.noData}</p>;
  if (result.target === null) return <p className="text-sm text-ink-soft">{t.noTargetHere}</p>;
  const name = nameOf(indicator, year, result.target);
  const shown = format.value(result.target, indicator.unit);
  return (
    <div>
      <Meter value={result.value} limit={result.target} better={indicator.better ?? 'up'} label={`${format.value(result.value, indicator.unit)}. ${name}: ${shown}`} />
      <p className="mt-2.5 flex justify-between gap-3 text-sm">
        <span className="text-ink-soft">{name}</span>
        <span className="figures font-semibold">{shown}</span>
      </p>
    </div>
  );
}

/** One key figure: what it is, how it stands against its target, and its path through the year. */
export function HeadlineCard({ area, indicator, result, year, trend, spark = true, title, className = '' }: { area: Area; indicator: Indicator; result: Result; year: number; trend: { indicator: Indicator; rows: Row[] }; spark?: boolean; title?: ReactNode; className?: string }) {
  const { say, format } = useWords();
  return (
    <Panel className={`relative flex min-w-0 flex-col p-5 sm:p-6 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="leading-snug font-semibold">{say(indicator.name)}</h2>
          {title}
        </div>
        <HowButton area={area} indicator={indicator} rows={trend.rows} detail={trend.indicator} />
      </div>
      <div className="mt-3 mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="wide text-3xl leading-none">{result.value === null ? '–' : <Figure value={result.value} format={(n) => format.value(n, indicator.unit)} />}</p>
        <TargetTag on={result.on_target} />
      </div>
      {spark && <Sparkline values={trend.rows.map((r) => r.value as number | null)} target={indicator.additive ? null : result.target} className="mb-5 h-14 self-start" />}
      <div className="mt-auto">
        <AgainstTarget indicator={indicator} result={result} year={year} />
      </div>
    </Panel>
  );
}
