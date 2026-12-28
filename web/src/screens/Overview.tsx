import { ArrowRight, Check, Equal, TriangleAlert } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Link } from 'wouter';
import { api, type OverviewData } from '../api.ts';
import { Legend, Trend } from '../charts/Trend.tsx';
import { running } from '../format.ts';
import { YearSwitch } from '../parts/Filters.tsx';
import { HowButton } from '../parts/Card.tsx';
import { AgainstTarget, HeadlineCard, TargetTag } from '../parts/Headline.tsx';
import { Failed, Waiting } from '../parts/states.tsx';
import { Facts, Figure, PageBand, PageBody, Panel, Ring } from '../plano/index.ts';
import { findIndicator, useFilters, useLoad, usePortal } from '../portal.ts';
import { useWords } from '../words.ts';

/** With five cards the rows are three and two, so the grid never ends in a gap. */
const SPAN: Record<number, string> = { 5: 'lg:col-span-2 [&:nth-child(n+4)]:lg:col-span-3', 1: 'lg:col-span-6' };

const link = 'inline-flex items-center gap-1.5 text-sm font-semibold text-accent underline-offset-4 hover:underline';

function useHeadlines(data: OverviewData) {
  const { session } = usePortal();
  return data.headlines.map((h) => {
    const area = session.areas.find((a) => a.id === h.area)!;
    const indicator = findIndicator(area, h.id);
    return { ...h, area, indicator, trend: { indicator: findIndicator(area, indicator.trend!), rows: h.trend } };
  });
}
type Item = ReturnType<typeof useHeadlines>[number];

function Lead({ item, year, href }: { item: Item; year: number; href: string }) {
  const { t, say, format } = useWords();
  const { indicator, area, trend } = item;
  const goal = indicator.target[year]!;
  const { months, series, target } = useMemo(() => {
    const values = trend.rows.map((r) => r.value);
    return {
      months: trend.rows.map((r) => r.month),
      series: [{ name: say(indicator.output[0]!.label), values: indicator.additive ? running(values) : values }],
      target: { name: indicator.better === 'down' ? t.limit : t.target, values: values.map((_, i) => (indicator.additive ? (goal / 12) * (i + 1) : goal)) },
    };
  }, [trend, indicator, goal, say, t]);
  return (
    <Panel className="min-w-0 p-5 sm:p-6 lg:col-span-2">
      <div className="flex items-start justify-between gap-3">
        <h2 className="wide text-lg leading-tight">{say(indicator.name)}</h2>
        <HowButton area={area} indicator={indicator} rows={trend.rows} detail={trend.indicator} />
      </div>
      <div className="mt-3 mb-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <p className="wide text-4xl leading-none sm:text-5xl">
          <Figure value={item.value ?? 0} format={(n) => format.value(n, indicator.unit)} />
        </p>
        <TargetTag on={item.on_target} />
      </div>
      <AgainstTarget indicator={indicator} result={item} year={year} />
      <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
        <Legend target={target.name} />
        <Link href={href} className={link}>
          {t.openArea(say(area.name))} <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
      <Trend months={months} series={series} target={target} unit={indicator.unit} kind="line" label={say(indicator.name)} className="h-56" />
    </Panel>
  );
}

function Row({ href, icon, title, children }: { href: string; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li>
      <Link href={href} className="group -mx-3 flex items-center gap-3 rounded-control px-3 py-3.5 transition-colors duration-150 hover:bg-accent-wash">
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-bad-wash text-bad">{icon}</span>
        <span className="min-w-0 flex-1 text-sm">
          <span className="block font-semibold">{title}</span>
          <span className="block text-ink-soft">{children}</span>
        </span>
        <ArrowRight size={16} aria-hidden className="shrink-0 text-accent transition-transform duration-150 group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}

/** Only what somebody has to act on: indicators off target and figures that don't match. */
function NeedsLook({ items, data, hrefOf }: { items: Item[]; data: OverviewData; hrefOf: (area: string) => string }) {
  const { t, say, format } = useWords();
  const { session } = usePortal();
  const off = items.filter((h) => h.on_target === false);
  const differ = data.run.checks.filter((c) => c.records.length);
  const checks = session.areas.flatMap((a) => a.checks);
  return (
    <Panel className="flex flex-col p-5 sm:p-6">
      <h2 className="wide text-lg leading-tight">{t.needsLook}</h2>
      {off.length + differ.length === 0 ? (
        <p className="mt-4 flex gap-3 text-sm">
          <Check size={20} aria-hidden className="shrink-0 text-good" /> {t.nothingNeeded}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {off.map((h) => (
            <Row key={h.id} href={hrefOf(h.area.id)} icon={<TriangleAlert size={18} aria-hidden />} title={say(h.indicator.name)}>
              {t.against(format.value(h.value, h.indicator.unit), format.value(h.target, h.indicator.unit), h.indicator.better === 'down')}
            </Row>
          ))}
          {differ.map((c) => {
            const check = checks.find((x) => x.id === c.check_id)!;
            return (
              <Row key={c.check_id} href="/checks" icon={<Equal size={18} aria-hidden />} title={say(check.name)}>
                {t.differsBy(format.value(Math.abs(c.report_value - c.portal_value), check.unit))}
              </Row>
            );
          })}
        </ul>
      )}
      <div className="mt-auto pt-6">
        <Facts
          items={[
            { label: t.lastLoad, value: format.moment(data.run.finished_at) },
            { label: t.loadedRows, value: format.number(data.run.sources.reduce((n, s) => n + s.rows_loaded, 0)) },
            { label: t.asideRows, value: format.number(data.run.issues.length) },
          ]}
        />
      </div>
    </Panel>
  );
}

function Loaded({ data }: { data: OverviewData }) {
  const { say } = useWords();
  const [first, ...rest] = useHeadlines(data);
  const { session } = usePortal();
  const hrefOf = (area: string) => `/${area}${data.year === session.years.at(-1) ? '' : `?year=${data.year}`}`;
  if (!first) return null;
  return (
    <>
      <div className="grid gap-6 lg:grid-cols-3">
        <Lead item={first} year={data.year} href={hrefOf(first.area.id)} />
        <NeedsLook items={[first, ...rest]} data={data} hrefOf={hrefOf} />
      </div>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-6">
        {rest.map((h) => (
          <HeadlineCard
            key={h.id}
            area={h.area}
            indicator={h.indicator}
            result={h}
            year={data.year}
            trend={h.trend}
            className={SPAN[rest.length] ?? 'lg:col-span-3'}
            title={
              <Link href={hrefOf(h.area.id)} className={link}>
                {say(h.area.name)}
              </Link>
            }
          />
        ))}
      </div>
    </>
  );
}

export function Overview() {
  const { t, format } = useWords();
  const { session } = usePortal();
  const { year, setYear } = useFilters([]);
  const { data, error, stale, retry } = useLoad(`overview ${year}`, () => api.overview(year));
  const latest = year === session.years.at(-1);
  const on = data?.headlines.filter((h) => h.on_target).length ?? 0;
  const total = data?.headlines.length ?? 0;
  return (
    <>
      <PageBand
        title={latest ? t.yearSoFar(year) : t.yearClosed(year)}
        meta={t.through(format.day(latest ? session.cutoff : `${year}-12-31`))}
        aside={
          <div className="flex items-center gap-5">
            <YearSwitch year={year} onChange={setYear} />
            <Ring on="deep" size={84} value={on} total={total} label={t.ringLabel(on, total)}>
              {data ? `${on}/${total}` : ''}
            </Ring>
          </div>
        }
      />
      <PageBody className={`space-y-6 transition-opacity duration-150 ${data && stale ? 'opacity-60' : ''}`}>{error && !stale ? <Failed code={error} onRetry={retry} /> : data ? <Loaded data={data} /> : <Waiting />}</PageBody>
    </>
  );
}
