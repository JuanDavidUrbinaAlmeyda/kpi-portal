import { BarChart, LineChart, ScatterChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { init, use, type ComposeOption, type ECharts } from 'echarts/core';
import type { BarSeriesOption, LineSeriesOption, ScatterSeriesOption } from 'echarts/charts';
import type { GridComponentOption, TooltipComponentOption } from 'echarts/components';
import { LabelLayout, UniversalTransition } from 'echarts/features';
import { SVGRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';
import { usePrefs } from '../plano/index.ts';

use([BarChart, LineChart, ScatterChart, GridComponent, TooltipComponent, LabelLayout, UniversalTransition, SVGRenderer]);

export type Option = ComposeOption<BarSeriesOption | LineSeriesOption | ScatterSeriesOption | GridComponentOption | TooltipComponentOption>;

const TOKENS = { ink: '--color-ink', soft: '--color-ink-soft', line: '--color-line', surface: '--color-surface', one: '--chart-1', two: '--chart-2' } as const;
export type Colors = Record<keyof typeof TOKENS, string>;

const readColors = () => {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(Object.entries(TOKENS).map(([name, token]) => [name, style.getPropertyValue(token).trim()])) as Colors;
};

/** What every chart shares: hairline grid, quiet axes and one tooltip style. */
export const base = (c: Colors): Option => ({
  textStyle: { fontFamily: "'Mona Sans Variable', system-ui, sans-serif", color: c.soft },
  grid: { left: 0, right: 12, top: 20, bottom: 4, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
  tooltip: {
    confine: true,
    backgroundColor: c.surface,
    borderColor: c.line,
    padding: [10, 12],
    textStyle: { color: c.ink, fontSize: 13 },
    axisPointer: { type: 'line', lineStyle: { color: c.soft, width: 1, type: 'solid' } },
  },
});
export const axisText = (c: Colors) => ({ color: c.soft, fontSize: 12 });

/** Draws the option again when it, the size or the mode changes. The label says in words what the drawing shows. */
export function Chart({ option, label, className = 'h-64' }: { option: (c: Colors) => Option; label: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<ECharts>(null);
  const { mode } = usePrefs();

  useEffect(() => {
    const drawing = init(box.current, null, { renderer: 'svg' });
    chart.current = drawing;
    const watch = new ResizeObserver(() => drawing.resize());
    watch.observe(box.current!);
    return () => {
      watch.disconnect();
      drawing.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    chart.current?.setOption({ animation: !still, animationDuration: 500, animationDurationUpdate: 500, animationEasingUpdate: 'cubicOut', ...option(readColors()) }, { notMerge: true });
  }, [option, mode]);

  return <div ref={box} role="img" aria-label={label} className={className} />;
}
