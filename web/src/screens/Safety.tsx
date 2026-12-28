import { useMemo } from 'react';
import { Legend, Trend } from '../charts/Trend.tsx';
import { Card } from '../parts/Card.tsx';
import { AgainstTarget, HeadlineCard, TargetTag } from '../parts/Headline.tsx';
import { Heatmap } from '../parts/Heatmap.tsx';
import { Figure, RankBars } from '../plano/index.ts';
import { useWords } from '../words.ts';
import { AreaScreen, type View } from './Area.tsx';

function Rate({ view }: { view: View }) {
  const { t, say, format } = useWords();
  const { indicator } = view.get('incident_rate');
  const { rows } = view.get('rate_by_month');
  const result = view.answer.headlines.incident_rate!;
  const { months, series, target } = useMemo(
    () => ({
      months: rows.map((r) => Number(r.month)),
      series: [{ name: say(indicator.output[0]!.label), values: rows.map((r) => r.value as number | null) }],
      target: result.target === null ? null : { name: t.limit, values: rows.map(() => result.target) },
    }),
    [rows, result.target, indicator, say, t],
  );
  return (
    <Card area={view.area} indicator={indicator} rows={rows} detail={view.get('rate_by_month').indicator} className="lg:col-span-2">
      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <p className="wide text-4xl leading-none sm:text-5xl">
          <Figure value={result.value ?? 0} format={(n) => format.value(n, 'decimal')} />
        </p>
        <TargetTag on={result.on_target} />
      </div>
      <AgainstTarget indicator={indicator} result={result} year={view.answer.year} />
      <div className="mt-6 mb-3">
        <Legend target={t.limit} />
      </div>
      <Trend months={months} series={series} target={target} unit="decimal" kind="line" label={say(view.get('rate_by_month').indicator.name)} className="h-64 lg:h-80" />
    </Card>
  );
}

function LostDays({ view }: { view: View }) {
  const { say } = useWords();
  const lost = view.get('lost_days_by_month');
  const { rows, indicator } = lost;
  const { months, series } = useMemo(() => ({ months: rows.map((r) => Number(r.month)), series: [{ name: say(indicator.output[1]!.label), values: rows.map((r) => Number(r.value)) }] }), [rows, indicator, say]);
  return (
    <Card {...lost}>
      <Trend months={months} series={series} unit="number" kind="bars" label={say(indicator.name)} className="h-64 lg:h-96" />
    </Card>
  );
}

export function Safety() {
  const { t, say, word } = useWords();
  return (
    <AreaScreen id="safety">
      {(view) => {
        const time = view.get('incidents_by_time');
        const sites = view.get('incidents_by_site');
        const kinds = view.get('incidents_by_kind');
        return (
          <>
            <div className="grid gap-6 lg:grid-cols-3">
              <Rate view={view} />
              <div className="flex flex-col gap-6">
                <HeadlineCard area={view.area} indicator={view.get('lost_days').indicator} result={view.answer.headlines.lost_days!} year={view.answer.year} trend={view.get('lost_days_by_month')} spark={false} />
                <Card {...kinds} className="flex-1">
                  <RankBars
                    label={say(kinds.indicator.name)}
                    picked={view.filters.active.kind}
                    onPick={(id) => view.filters.pick('kind', id)}
                    items={kinds.rows.map((r) => ({ id: String(r.kind), label: word('kind', r.kind!), value: Number(r.value), shown: String(r.value) }))}
                  />
                </Card>
              </div>
            </div>
            <Card {...time}>
              <Heatmap rows={time.rows} caption={say(time.indicator.name)} />
            </Card>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card {...sites}>
                <RankBars
                  label={say(sites.indicator.name)}
                  picked={view.filters.active.site}
                  onPick={(id) => view.filters.pick('site', id)}
                  items={sites.rows.map((r) => ({ id: String(r.site), label: r.site, value: Number(r.value), shown: String(r.value), note: t.daysLost(Number(r.lost_days)) }))}
                />
              </Card>
              <LostDays view={view} />
            </div>
          </>
        );
      }}
    </AreaScreen>
  );
}
