import type { Row } from '../api.ts';
import { useWords } from '../words.ts';

const DAYS = [1, 2, 3, 4, 5, 6];
const SLOTS = [1, 2, 3, 4, 5];

/** Weekdays by time of day. It's a real table, so the darker the cell and the number inside say the same. */
export function Heatmap({ rows, caption }: { rows: Row[]; caption: string }) {
  const { word } = useWords();
  const at = (day: number, slot: number) => Number(rows.find((r) => r.weekday === day && r.slot === slot)?.value ?? 0);
  const top = Math.max(1, ...rows.map((r) => Number(r.value)));
  const step = (n: number) => Math.max(1, Math.ceil((n / top) * 5));
  return (
    <table className="w-full table-fixed border-separate border-spacing-0.5 text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <td className="w-11" />
          {SLOTS.map((s) => (
            <th key={s} scope="col" className="px-0.5 pb-2 text-xs font-medium text-ink-soft">
              {word('slot', s)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {DAYS.map((d) => (
          <tr key={d}>
            <th scope="row" className="pr-2 text-left text-xs font-medium text-ink-soft">
              {word('weekday', d)}
            </th>
            {SLOTS.map((s) => {
              const n = at(d, s);
              return (
                <td
                  key={s}
                  className={`figures h-11 rounded-[4px] text-center font-semibold transition-colors duration-300 ${n ? '' : 'bg-canvas text-ink-soft'}`}
                  style={n ? { background: `var(--heat-${step(n)})`, color: `var(--heat-ink-${step(n) > 2 ? 'high' : 'low'})` } : undefined}
                >
                  {n}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
