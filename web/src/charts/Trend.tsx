import { useMemo } from 'react';
import type { Unit } from '../api.ts';
import { useWords } from '../words.ts';
import { axisText, base, Chart, type Colors, type Option } from './Chart.tsx';

export interface Series {
  name: string;
  values: (number | null)[];
}

const row = (color: string, name: string, value: string) =>
  `<div style="display:flex;align-items:center;gap:8px;margin-top:4px"><span style="width:10px;height:10px;border-radius:3px;background:${color}"></span>${name}<b style="margin-left:auto;padding-left:16px">${value}</b></div>`;

/** Months on the horizontal axis. Bars for what happened in each month, a line for what adds up. */
export function Trend({ months, series, unit, kind, target, label, className }: { months: number[]; series: Series[]; unit: Unit; kind: 'bars' | 'line'; target?: Series | null; label: string; className?: string }) {
  const { format } = useWords();
  const option = useMemo(
    () =>
      (c: Colors): Option => {
        const colors = [c.one, c.two];
        const last = series[0]!.values.findLastIndex((v) => v !== null);
        const shared = base(c);
        return {
          ...shared,
          xAxis: { type: 'category', data: months.map((m) => format.month(m)), axisTick: { show: false }, axisLine: { lineStyle: { color: c.line } }, axisLabel: { ...axisText(c), hideOverlap: true }, boundaryGap: true },
          yAxis: { type: 'value', splitNumber: 4, splitLine: { lineStyle: { color: c.line } }, axisLabel: { ...axisText(c), formatter: (v: number) => format.value(v, unit).replace(unit === 'percent' ? /[.,]0(?=\s?%)/ : /$^/, '') } },
          tooltip: {
            ...shared.tooltip,
            trigger: 'axis',
            formatter: (points) => {
              const at = (Array.isArray(points) ? points[0] : points)?.dataIndex ?? 0;
              return [
                `<b>${format.month(months[at]!, 'long')}</b>`,
                ...series.map((s, i) => row(colors[i]!, s.name, format.value(s.values[at] ?? null, unit))),
                ...(target ? [row(c.soft, target.name, format.value(target.values[at] ?? null, unit))] : []),
              ].join('');
            },
          },
          series: [
            ...series.map((s, i) =>
              kind === 'bars'
                ? {
                    type: 'bar' as const,
                    id: `s${i}`,
                    name: s.name,
                    data: s.values,
                    barMaxWidth: 24,
                    barGap: '12%',
                    barCategoryGap: '35%',
                    itemStyle: { color: colors[i]!, borderRadius: [4, 4, 0, 0] },
                    universalTransition: true,
                  }
                : {
                    type: 'line' as const,
                    id: `s${i}`,
                    name: s.name,
                    data: s.values,
                    symbol: 'circle',
                    symbolSize: 9,
                    showSymbol: true,
                    lineStyle: { width: 2, color: colors[i]! },
                    itemStyle: { color: colors[i]!, borderColor: c.surface, borderWidth: 2 },
                    areaStyle: { color: colors[i]!, opacity: 0.1 },
                    label: { show: true, position: 'top' as const, distance: 8, color: c.ink, fontWeight: 600, fontSize: 13, align: 'right' as const, formatter: (p: { dataIndex: number }) => (p.dataIndex === last ? format.value(s.values[last]!, unit) : '') },
                    universalTransition: true,
                    z: 3,
                  },
            ),
            ...(target ? [{ type: 'line' as const, id: 'target', name: target.name, data: target.values, symbol: 'none', lineStyle: { width: 1.5, type: [6, 4], color: c.soft }, z: 2 }] : []),
          ],
        };
      },
    [months, series, unit, kind, target, format],
  );
  return <Chart option={option} label={label} {...(className ? { className } : {})} />;
}

/** Names the colors of a chart. The dashed line is always the target. */
export function Legend({ items, target }: { items?: string[]; target?: string | undefined }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-soft">
      {items?.map((name, i) => (
        <li key={name} className="flex items-center gap-2">
          <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: `var(--chart-${i + 1})` }} />
          {name}
        </li>
      ))}
      {target && (
        <li className="flex items-center gap-2">
          <svg aria-hidden width="20" height="2" className="stroke-ink-soft">
            <path d="M0 1H20" strokeWidth="1.5" strokeDasharray="6 4" />
          </svg>
          {target}
        </li>
      )}
    </ul>
  );
}
