import { FilterX } from 'lucide-react';
import type { Area } from '../api.ts';
import { Button, Panel, Segmented, SelectField } from '../plano/index.ts';
import { usePortal, type useFilters } from '../portal.ts';
import { useWords } from '../words.ts';

export function YearSwitch({ year, onChange }: { year: number; onChange: (year: number) => void }) {
  const { t } = useWords();
  const { years } = usePortal().session;
  return <Segmented label={t.year} value={String(year)} onChange={(y) => onChange(Number(y))} options={years.map((y) => ({ value: String(y), label: String(y) }))} />;
}

/** One row over the whole page: everything below answers to it. */
export function Filters({ area, options, filters }: { area: Area; options: Record<string, string[]>; filters: ReturnType<typeof useFilters> }) {
  const { t, say, word } = useWords();
  const names = Object.keys(area.filters);
  return (
    <Panel className="flex flex-wrap items-end gap-4 p-4 sm:px-6">
      {names.map((name) => {
        const { label, words } = area.filters[name]!;
        return (
          <div key={name} className="min-w-36 flex-1 sm:max-w-60">
            <SelectField id={`filter-${name}`} label={say(label)} value={filters.active[name] ?? ''} onChange={(e) => filters.pick(name, e.target.value)}>
              <option value="">{t.all}</option>
              {options[name]?.map((v) => (
                <option key={v} value={v}>
                  {word(words, v)}
                </option>
              ))}
            </SelectField>
          </div>
        );
      })}
      {Object.keys(filters.active).length > 0 && (
        <Button look="quiet" onClick={filters.clear}>
          <FilterX size={18} aria-hidden /> {t.clearFilters}
        </Button>
      )}
    </Panel>
  );
}
