import { useMemo } from 'react';
import type { Row } from '../api.ts';
import { isFast, Pace } from '../charts/Pace.tsx';
import { Legend, Trend } from '../charts/Trend.tsx';
import { Card } from '../parts/Card.tsx';
import { HeadlineCard } from '../parts/Headline.tsx';
import { Meter, Panel, RankBars, ShareBar } from '../plano/index.ts';
import { useWords } from '../words.ts';
import { AreaScreen, type View } from './Area.tsx';

/** The projects to call first. */
function Fast({ projects }: { projects: Row[] }) {
  const { t, format } = useWords();
  const fast = projects.filter(isFast).slice(0, 5);
  return (
    <Panel className="p-5 sm:p-6">
      <h2 className="wide text-lg leading-tight">{t.fastest}</h2>
      <p className="mt-1.5 text-sm text-ink-soft">{fast.length ? t.fastestNote : t.noneFast}</p>
      <ul className="mt-4 divide-y divide-line">
        {fast.map((p) => {
          const words = t.ofBudget(format.value(Number(p.spent), 'percent'), format.value(Number(p.progress), 'percent'));
          return (
            <li key={String(p.id)} className="py-3.5 first:pt-0 last:pb-0">
              <p className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold">{p.name}</span>
                <span className="font-mono text-ink-soft">{p.id}</span>
              </p>
              <Meter className="my-2.5" value={Number(p.spent)} limit={Number(p.progress)} label={words} />
              <p className="text-xs text-ink-soft">
                {words}. {p.manager}
              </p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function Money({ view }: { view: View }) {
  const { say } = useWords();
  const both = view.get('invoiced_and_cost');
  const { rows, indicator } = both;
  const { months, series } = useMemo(
    () => ({
      months: rows.map((r) => Number(r.month)),
      series: ['invoiced', 'cost'].map((id) => ({ name: say(indicator.output.find((o) => o.name === id)!.label), values: rows.map((r) => Number(r[id])) })),
    }),
    [rows, indicator, say],
  );
  return (
    <Card {...both} aside={<Legend items={series.map((s) => s.name)} />}>
      <Trend months={months} series={series} unit="money" kind="bars" label={say(indicator.name)} />
    </Card>
  );
}

export function Projects() {
  const { t, say, word, format } = useWords();
  return (
    <AreaScreen id="projects">
      {(view) => {
        const { headlines, year } = view.answer;
        const pace = view.get('spent_and_progress');
        const category = view.get('cost_by_category');
        const sectors = view.get('margin_by_sector');
        return (
          <>
            <div className="grid gap-6 lg:grid-cols-3">
              <Card {...pace} aside={<Legend items={[t.workFaster, t.moneyFaster]} target={t.samePace} />} className="lg:col-span-2">
                <Pace projects={pace.rows} label={say(pace.indicator.name)} />
              </Card>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
                <HeadlineCard area={view.area} indicator={view.get('margin').indicator} result={headlines.margin!} year={year} trend={view.get('margin_by_month')} />
                <HeadlineCard area={view.area} indicator={view.get('on_time').indicator} result={headlines.on_time!} year={year} trend={view.get('on_time_by_month')} />
              </div>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Fast projects={pace.rows} />
              <Card {...sectors} note={`${t.target}: ${format.value(view.get('margin').indicator.target[year]!, 'percent')}`}>
                <RankBars
                  label={say(sectors.indicator.name)}
                  target={view.get('margin').indicator.target[year]}
                  picked={view.filters.active.sector}
                  onPick={(id) => view.filters.pick('sector', id)}
                  items={sectors.rows.map((r) => ({ id: String(r.sector), label: word('sector', r.sector!), value: Number(r.value), shown: format.value(Number(r.value), 'percent'), note: t.invoicedNote(format.value(Number(r.invoiced), 'money')) }))}
                />
              </Card>
            </div>
            <Money view={view} />
            <Card {...category}>
                <ShareBar format={(n) => format.value(n, 'money')} parts={category.rows.map((r) => ({ label: word('category', r.category!), value: Number(r.value) }))} />
            </Card>
          </>
        );
      }}
    </AreaScreen>
  );
}
