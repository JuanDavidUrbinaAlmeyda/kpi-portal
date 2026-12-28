import { FileCheck, HardHat, LayoutDashboard, Ruler, TrendingUp } from 'lucide-react';
import { useEffect, useMemo, useRef, type ComponentType } from 'react';
import { Link, Route, Switch, useLocation, useSearch } from 'wouter';
import type { AreaId, Session, User } from './api.ts';
import { AppShell, PageBand, PageBody, Panel, type NavItem } from './plano/index.ts';
import { PortalContext } from './portal.ts';
import { REVISION } from './revision.ts';
import { Checks } from './screens/Checks.tsx';
import { Overview } from './screens/Overview.tsx';
import { Projects } from './screens/Projects.tsx';
import { Safety } from './screens/Safety.tsx';
import { Sales } from './screens/Sales.tsx';
import { useWords } from './words.ts';

const SCREENS: Record<AreaId, { icon: NavItem['icon']; Screen: ComponentType }> = {
  sales: { icon: TrendingUp, Screen: Sales },
  projects: { icon: Ruler, Screen: Projects },
  safety: { icon: HardHat, Screen: Safety },
};

function Missing() {
  const { t } = useWords();
  return (
    <>
      <PageBand title={t.missingTitle} />
      <PageBody>
        <Panel className="p-6">
          <p>{t.missingBody}</p>
          <Link href="/" className="mt-4 inline-block font-semibold text-accent underline underline-offset-4">
            {t.toStart}
          </Link>
        </Panel>
      </PageBody>
    </>
  );
}

export default function Portal({ session, onSignedOut, onSignOut }: { session: Session & { user: User }; onSignedOut: () => void; onSignOut: () => void }) {
  const { t, say } = useWords();
  const [location, navigate] = useLocation();
  const year = new URLSearchParams(useSearch()).get('year');
  const keep = (path: string) => (year ? `${path}?year=${year}` : path);

  // A new screen starts at the top, and a screen reader starts reading it.
  const last = useRef(location);
  useEffect(() => {
    if (last.current === location) return;
    last.current = location;
    scrollTo(0, 0);
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [location]);

  const nav: NavItem[] = [
    { label: t.overview, href: keep('/'), icon: LayoutDashboard, active: location === '/' },
    ...session.areas.map((a) => ({ label: say(a.name), href: keep(`/${a.id}`), icon: SCREENS[a.id].icon, active: location === `/${a.id}` })),
    { label: t.checks, href: '/checks', icon: FileCheck, active: location === '/checks' },
  ];
  return (
    <PortalContext value={useMemo(() => ({ session, onSignedOut }), [session, onSignedOut])}>
      <AppShell theme="indicators" revision={REVISION} user={{ name: session.user.name, job: t.jobs[session.user.job] ?? '' }} nav={nav} onNavigate={navigate} onSignOut={onSignOut}>
        <Switch>
          <Route path="/" component={Overview} />
          <Route path="/checks" component={Checks} />
          {session.areas.map((a) => (
            <Route key={a.id} path={`/${a.id}`} component={SCREENS[a.id].Screen} />
          ))}
          <Route component={Missing} />
        </Switch>
      </AppShell>
    </PortalContext>
  );
}
