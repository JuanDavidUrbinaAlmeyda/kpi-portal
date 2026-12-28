import { useMemo, useState } from 'react';
import { Legend, Trend } from '../charts/Trend.tsx';
import { running } from '../format.ts';
import { Card } from '../parts/Card.tsx';
import { AgainstTarget, HeadlineCard, TargetTag } from '../parts/Headline.tsx';
import { Figure, RankBars, Segmented, StageTrack } from '../plano/index.ts';
import { useWords } from '../words.ts';
import { AreaScreen, type View } from './Area.tsx';

const STATES = { lead: 'next', proposal: 'next', negotiation: 'now' } as const;

/** The year's sales, month by month or adding up towards the target. */
function Won({ view }: { view: View }) {
  const { t, say, format } = useWords();
  const [mode, setMode] = useState<'total' | 'month'>('total');
  const { indicator } = view.get('won_value');
  const byMonth = view.get('won_by_month').rows;
  const result = view.answer.headlines.won_value!;
  const goal = result.target === null ? null : indicator.target[view.answer.year]! / 12;
  const { months, series, target } = useMemo(() => {
    const values = byMonth.map((r) => Number(r.value));
    const total = mode === 'total';
    return {
      months: byMonth.map((r) => Number(r.month)),
      series: [{ name: say(indicator.output[0]!.label), values: total ? running(values) : values }],
      target: goal === null ? null : { name: t.target, values: values.map((_, i) => goal * (total ? i + 1 : 1)) },
    };
  }, [byMonth, mode, goal, indicator, say, t]);
  return (
    <Card area={view.area} indicator={indicator} rows={byMonth} detail={view.get('won_by_month').indicator} className="lg:col-span-2">
      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <p className="wide text-4xl leading-none sm:text-5xl">
          <Figure value={result.value ?? 0} format={(n) => format.value(n, 'money')} />
        </p>
        <TargetTag on={result.on_target} />
      </div>
      <AgainstTarget indicator={indicator} result={result} year={view.answer.year} />
      <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
        <Segmented label={t.view} value={mode} onChange={setMode} options={[{ value: 'total', label: t.runningTotal }, { value: 'month', label: t.byMonth }]} />
        {target && <Legend target={t.target} />}
      </div>
      <Trend months={months} series={series} target={target} unit="money" kind={mode === 'total' ? 'line' : 'bars'} label={`${say(indicator.name)}. ${mode === 'total' ? t.runningTotal : t.byMonth}`} />
    </Card>
  );
}

export function Sales() {
  const { t, say, word, format } = useWords();
  return (
    <AreaScreen id="sales">
      {(view) => {
        const pipeline = view.get('pipeline_by_stage');
        const sectors = view.get('won_by_sector');
        const owners = view.get('won_by_owner');
        const rate = view.get('win_rate');
        return (
          <>
            <div className="grid gap-6 lg:grid-cols-3">
              <Won view={view} />
              <div className="flex min-w-0 flex-col gap-6">
                <HeadlineCard area={view.area} indicator={rate.indicator} result={view.answer.headlines.win_rate!} year={view.answer.year} trend={view.get('win_rate_by_month')} />
                <Card {...pipeline} className="flex-1">
                  <StageTrack
                    label={say(pipeline.indicator.name)}
                    stages={pipeline.rows.map((r) => ({
                      label: word('stage', r.stage!),
                      value: r.deals,
                      note: <span className="figures">{format.value(Number(r.value), 'money')}</span>,
                      state: STATES[r.stage as keyof typeof STATES],
                    }))}
                  />
                </Card>
              </div>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card {...sectors}>
                <RankBars
                  label={say(sectors.indicator.name)}
                  picked={view.filters.active.sector}
                  onPick={(id) => view.filters.pick('sector', id)}
                  items={sectors.rows.map((r) => ({ id: String(r.sector), label: word('sector', r.sector!), value: Number(r.value), shown: format.value(Number(r.value), 'money'), note: t.deals(Number(r.deals)) }))}
                />
              </Card>
              <Card {...owners}>
                <RankBars
                  label={say(owners.indicator.name)}
                  picked={view.filters.active.owner}
                  onPick={(id) => view.filters.pick('owner', id)}
                  items={owners.rows.map((r) => ({ id: String(r.owner), label: r.owner, value: Number(r.value), shown: format.value(Number(r.value), 'money'), note: t.closes(format.value(Number(r.win_rate), 'percent')) }))}
                />
              </Card>
            </div>
          </>
        );
      }}
    </AreaScreen>
  );
}
