import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function enter(page: Page, name: 'Grace' | 'Omar' = 'Grace') {
  await page.goto('/');
  await page.getByRole('button', { name: new RegExp(`^${name}|${name} `) }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'How 2026 is going' })).toBeVisible();
}
const title = (page: Page, name: string) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible();

test('the manager goes from a figure off target to its query', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await enter(page);
  await expect(page.getByRole('img', { name: '4 of 6 indicators on target' })).toBeVisible();

  await page.getByRole('link', { name: /^Gross margin 21\.6%, target 24\.0%/ }).click();
  await title(page, 'Projects');
  await page.getByRole('button', { name: 'How “Gross margin” is calculated' }).click();
  const drawer = page.getByRole('dialog', { name: 'Gross margin' });
  await expect(drawer.getByLabel('Query')).toContainText('SELECT');
  await expect(drawer.getByText('project_ledger.xlsx')).toBeVisible();
  await expect(drawer.getByRole('row')).toHaveCount(12); // the header and eleven months
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  expect(problems).toEqual([]);
});

test('a click on a bar filters the page, and the address keeps it', async ({ page }) => {
  await enter(page);
  await page.goto('/sales');
  const energy = page.getByRole('button', { name: /^Energy/ });
  await energy.click();
  await expect(page).toHaveURL(/\/sales\?sector=energy$/);
  await expect(page.getByText('The target is for the whole company')).toBeVisible();

  await page.reload();
  await expect(energy).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('combobox', { name: 'Sector' })).toHaveValue('energy');
  await energy.click();
  await expect(page).toHaveURL(/\/sales$/);
});

test('the checks show which records don’t match, and run again', async ({ page }) => {
  await enter(page);
  await page.goto('/checks');
  await title(page, 'Do the figures match?');
  const records = page.getByRole('table', { name: '2 records explain it' });
  await expect(records.getByRole('row', { name: /D-1096 Negotiation/ })).toBeVisible();
  await expect(records.getByRole('row', { name: /D-1115 Negotiation/ })).toBeVisible();
  await page.getByRole('button', { name: 'Run again' }).click();
  await expect(page.getByText('The sources were read and checked again.')).toBeVisible();
});

test('a lead only gets their own area', async ({ page }) => {
  await enter(page, 'Omar');
  const nav = page.getByRole('navigation').filter({ visible: true });
  await expect(nav.getByRole('link')).toHaveText(['Overview', 'Safety', 'Checks']);
  await page.goto('/sales');
  await title(page, 'This page isn’t here');
  // The screen isn't what protects the data: the server refuses too.
  expect((await page.request.get('/api/areas/sales?year=2026')).status()).toBe(403);
  await page.goto('/checks');
  await title(page, 'Do the figures match?');
  await expect(page.getByRole('button', { name: 'Run again' })).toHaveCount(0);
});

test('signing in with a wrong password says so, and signing out closes the door', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email').fill('lucia@northvale.example');
  await page.getByLabel('Password').fill('not-this-one');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('The email or the password isn’t right.')).toBeVisible();
  await page.getByLabel('Password').fill('demo-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await title(page, 'How 2026 is going');
  await page.getByRole('button', { name: 'Sign out' }).filter({ visible: true }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect((await page.request.get('/api/overview?year=2026')).status()).toBe(401);
});

test('the language and the mode change everything and stay', async ({ page }) => {
  await enter(page);
  await page.getByRole('button', { name: 'Español' }).filter({ visible: true }).click();
  await title(page, 'Así va 2026');
  await page.getByRole('button', { name: 'Modo oscuro' }).filter({ visible: true }).click();
  await page.reload();
  await title(page, 'Así va 2026');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
});

test('a filter that doesn’t exist has a way out', async ({ page }) => {
  await enter(page);
  await page.goto('/safety?site=nowhere');
  await expect(page.getByRole('alert')).toHaveText('That filter doesn’t exist here.');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('heading', { name: 'Incident rate' })).toBeVisible();
});

test('with reduced motion the charts are drawn at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page);
  await page.goto('/projects');
  const line = page.getByRole('img', { name: 'Invoiced and spent' }).locator('path').first();
  await expect(line).toBeAttached();
  // Any other value turns each path into a transition, and the browser leaves some half done.
  expect(await line.evaluate((e) => getComputedStyle(e).transitionDuration)).toBe('0s');
});

for (const mode of ['light', 'dark'] as const) {
  test(`every screen is accessible and fits, in ${mode}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
    const review = async (where: string) => {
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${where}: ${v.id} ${v.nodes[0]?.target}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), where).toBeLessThanOrEqual(0);
    };
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await review('sign in');
    await enter(page);
    for (const where of ['/', '/sales', '/projects', '/safety', '/checks']) {
      await page.goto(where);
      await expect(page.locator('main h2').first()).toBeVisible();
      await review(where);
    }
    await page.goto('/sales');
    await page.getByRole('button', { name: 'How “Win rate” is calculated' }).click();
    await expect(page.getByRole('dialog').getByRole('table')).toBeVisible();
    await review('drawer');
  });
}
