import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function checkAccessibility(page: Page) {
  const original = page.viewportSize();
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 840 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      page.url(),
    ).toBeLessThanOrEqual(width);
  }
  if (original) await page.setViewportSize(original);
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    result.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
  ).toEqual([]);
}

test('tenant searches, starts a hold and sees the signed payment confirmation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.getByRole('searchbox').fill('Furnished room near Laurier');
  await page.getByRole('button', { name: 'Find a place' }).click();
  await expect(
    page.getByRole('link', { name: 'Budget room in a six-bedroom house on Sunview' }),
  ).toBeVisible();
  await checkAccessibility(page);
  await page.getByRole('link', { name: 'Budget room in a six-bedroom house on Sunview' }).click();
  await page.getByRole('link', { name: 'Sign in to reserve' }).click();
  await page.getByRole('button', { name: 'Sign in as test tenant' }).click();
  await page.getByRole('button', { name: 'Reserve this term' }).click();
  await page.getByRole('button', { name: 'Complete test payment' }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Confirmed');
  await checkAccessibility(page);
  await page.getByRole('link', { name: 'All bookings' }).click();
  await expect(page.getByRole('main')).toContainText(
    'Budget room in a six-bedroom house on Sunview',
  );
  await checkAccessibility(page);
});

test('landlord publishes a draft that a signed-out visitor can open', async ({ page, browser }) => {
  await page.goto('/landlord/listings/new');
  await page.getByRole('button', { name: 'Sign in as test landlord' }).click();
  await expect(page.getByLabel('Title', { exact: true })).toBeVisible();
  await checkAccessibility(page);
  await page.getByLabel('Title', { exact: true }).fill('Furnished studio on Willow Street');
  await page
    .getByLabel('Description', { exact: true })
    .fill('A furnished studio with its own kitchen, laundry and a desk near campus.');
  await page.getByRole('radio', { name: /Entire place/ }).check();
  await page.getByLabel('Kind of place').selectOption('APARTMENT');
  await page.getByLabel('Bedrooms', { exact: true }).selectOption('0');
  await page.getByLabel('Bathrooms', { exact: true }).selectOption('1');
  await page.getByLabel('Rent per month').fill('980');
  await page.getByLabel('Deposit', { exact: true }).fill('400');
  await page.getByLabel('Lease starts').selectOption({ index: 1 });
  await page.getByRole('radio', { name: /4 months/i }).check();
  await page.getByLabel('Laundry', { exact: true }).selectOption('IN_UNIT');
  await page.getByLabel('Neighbourhood', { exact: true }).selectOption('northdale');
  await page.getByLabel('Street', { exact: true }).fill('Willow Street near campus');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { name: 'Your listings', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Publish / }).click();
  await expect(page.getByRole('button', { name: /^Unpublish / })).toBeVisible();
  await checkAccessibility(page);
  const href = await page
    .getByRole('link', { name: 'Furnished studio on Willow Street', exact: true })
    .getAttribute('href');
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4189' });
  const visitor = await context.newPage();
  try {
    await visitor.goto(href!);
    await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(
      'Furnished studio on Willow Street',
    );
    await checkAccessibility(visitor);
  } finally {
    await context.close();
  }
  await page
    .getByRole('link', { name: /^Edit / })
    .first()
    .click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    'Furnished studio on Willow Street',
  );
  await checkAccessibility(page);
  await page.goto('/landlord/bookings');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/bookings/i);
  await checkAccessibility(page);
});

test('public pages, onboarding and account settings fit each supported width', async ({ page }) => {
  for (const path of ['/', '/about', '/privacy', '/missing-page', '/sign-in']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await checkAccessibility(page);
  }
  await page.getByRole('button', { name: /sign in as new/i }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome');
  await checkAccessibility(page);
  await page.getByRole('radio', { name: /looking for a place/i }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/account');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/account/i);
  await checkAccessibility(page);
});
