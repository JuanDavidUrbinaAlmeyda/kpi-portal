export interface Text {
  en: string;
  es: string;
}
export type Unit = 'text' | 'number' | 'money' | 'percent' | 'decimal' | 'month';
export type AreaId = 'sales' | 'projects' | 'safety';

export interface Indicator {
  id: string;
  name: Text;
  definition: Text;
  owner: string;
  unit: Unit;
  headline: boolean;
  better: 'up' | 'down' | null;
  target: Record<string, number>;
  additive: boolean;
  trend: string | null;
  filters: string[];
  sql: string;
  output: { name: string; type: Unit; label: Text; words: string | null }[];
}
export interface Area {
  id: AreaId;
  name: Text;
  source: string;
  filters: Record<string, { label: Text; words: string | null }>;
  indicators: Indicator[];
  checks: { id: string; name: Text; report_name: Text; unit: Unit; note_words: string | null }[];
}
export interface User {
  email: string;
  name: string;
  job: string;
  areas: AreaId[];
  can_run: boolean;
}
export interface Session {
  user: User | null;
  cutoff: string;
  years: number[];
  areas: Area[];
}

export type Row = Record<string, string | number | null>;
export interface Headline {
  value: number | null;
  target: number | null;
  on_target: boolean | null;
}
export interface CheckResult {
  area: AreaId;
  check_id: string;
  report_value: number;
  portal_value: number;
  records: { id: string; report: number | null; portal: number | null; note: string | null }[];
}
export interface Run {
  trigger: 'start' | 'schedule' | 'person';
  finished_at: string;
  sources: { area: AreaId; source: string; file: string; rows_read: number; rows_repeated: number; rows_repaired: number; rows_set_aside: number; rows_loaded: number }[];
  issues: { source: string; position: number; ref: string; reason: string; detail: string }[];
  checks: CheckResult[];
}
export interface OverviewData {
  year: number;
  headlines: (Headline & { area: AreaId; id: string; trend: { month: number; value: number | null }[] })[];
  run: Run;
}
export interface AreaData {
  year: number;
  filters: Record<string, string>;
  options: Record<string, string[]>;
  data: Record<string, Row[]>;
  headlines: Record<string, Headline>;
}

/** `code` is turned into words by the screen, in the person's language. */
export class ApiError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

async function request<T>(method: string, path: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { method, ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  } catch {
    throw new ApiError('offline');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new ApiError(data?.code ?? 'server');
  return data as T;
}

export const api = {
  session: () => request<Session>('GET', '/session'),
  signIn: (email: string, password: string) => request<Session>('POST', '/sign-in', { email, password }),
  signOut: () => request<Session>('POST', '/sign-out'),
  overview: (year: number) => request<OverviewData>('GET', `/overview?year=${year}`),
  area: (id: AreaId, query: string) => request<AreaData>('GET', `/areas/${id}?${query}`),
  latestRun: () => request<Run>('GET', '/runs/latest'),
  run: () => request<Run>('POST', '/runs'),
};
