import { format as text } from 'echarts/core';
import { useMemo } from 'react';
import type { Row } from '../api.ts';
import { useWords } from '../words.ts';
import { axisText, base, Chart, type Colors, type Option } from './Chart.tsx';

/** A project counts as fast when its spending is more than three points ahead of its work. */
export const isFast = (p: Row) => Number(p.spent) - Number(p.progress) > 0.03;

/** Each project by how much work is done and how much budget is gone. Over the diagonal, money runs faster than the work. */
export function Pace({ projects, label }: { projects: Row[]; label: string }) {
  const { t, format } = useWords();
  const option = useMemo(
    () =>
      (c: Colors): Option => {
        const top = Math.max(1.1, ...projects.map((p) => Number(p.spent) + 0.08));
        const shared = base(c);
        const worst = new Set(projects.filter(isFast).slice(0, 3).map((p) => p.id));
        const points = (fast: boolean) => projects.filter((p) => isFast(p) === fast);
        const percent = (n: number) => `${Math.round(n * 100)}%`;
        const axis = { type: 'value' as const, min: 0, splitLine: { lineStyle: { color: c.line } }, axisLine: { show: false }, axisTick: { show: false }, nameTextStyle: { ...axisText(c) }, axisLabel: { ...axisText(c), formatter: percent } };
        return {
          ...shared,
          grid: { ...shared.grid, right: 20, top: 34, bottom: 26 },
          xAxis: { ...axis, max: 1.05, interval: 0.25, name: t.lists.pace!.progress!, nameLocation: 'middle', nameGap: 30, axisLabel: { ...axis.axisLabel, showMaxLabel: false } },
          yAxis: { ...axis, max: top, interval: 0.25, name: t.lists.pace!.spent!, nameLocation: 'end', nameGap: 14, nameTextStyle: { ...axisText(c), align: 'left' }, axisLabel: { ...axis.axisLabel, showMaxLabel: false } },
          tooltip: {
            ...shared.tooltip,
            trigger: 'item',
            formatter: (point) => {
              const p = projects.find((x) => x.id === (Array.isArray(point) ? point[0] : point)?.name);
              return p ? `<b>${text.encodeHTML(String(p.name))}</b><br>${text.encodeHTML(String(p.manager))}<br>${t.ofBudget(format.value(Number(p.spent), 'percent'), format.value(Number(p.progress), 'percent'))}` : '';
            },
          },
          series: [
            { type: 'line', silent: true, symbol: 'none', data: [[0, 0], [Math.min(1.05, top), Math.min(1.05, top)]], lineStyle: { width: 1.5, type: [6, 4], color: c.soft }, tooltip: { show: false } },
            ...[false, true].map((fast) => ({
              type: 'scatter' as const,
              symbolSize: 14,
              data: points(fast).map((p) => ({ name: String(p.id), value: [Number(p.progress), Number(p.spent)] })),
              itemStyle: { color: fast ? c.two : c.one, borderColor: c.surface, borderWidth: 2 },
              labelLayout: { hideOverlap: true },
              label: { show: true, position: 'left' as const, distance: 8, color: c.ink, fontWeight: 600, fontSize: 12, formatter: (p: { name: string }) => (worst.has(p.name) ? String(projects.find((x) => x.id === p.name)?.name) : '') },
            })),
          ],
        };
      },
    [projects, t, format],
  );
  return <Chart option={option} label={label} className="h-80" />;
}
