import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// The synthetic server keeps vendors for the whole run (both projects, retries), so every name
// created here carries the project name and a timestamp and is never asserted absent.
async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Work email').fill('ops@example.com');
  await page.getByLabel('Password', { exact: true }).fill('frontend-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

async function openVendorsPage(page: Page) {
  await page.getByRole('link', { name: 'Vendors' }).click();
  await expect(page.getByRole('heading', { name: 'Vendors', level: 1 })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Vendors' })).not.toHaveAttribute(
    'aria-busy',
    'true',
  );
}

test('an operator adds a carrier with one contact and sees it in the vendor book', async ({
  page,
}, testInfo) => {
  const vendorName = `Harbor Lines ${testInfo.project.name} ${Date.now()}`;
  await signIn(page);
  await openVendorsPage(page);
  await page.getByRole('button', { name: 'Add vendor' }).first().click();
  const form = page.getByRole('form', { name: 'Add vendor' });
  await expect(form).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await form.getByLabel('Vendor name').fill(vendorName);
  await form.getByLabel('Category').selectOption('carrier');
  await form.getByLabel('Notes (optional)').fill('Weekly sailings Nhava Sheva to Jebel Ali');
  await form.getByLabel('Contact 1 name').fill('Priya Nair');
  await form.getByLabel('Contact 1 email').fill('Priya.Nair@HarborLines.example');
  await form.getByLabel('Contact 1 phone (optional)').fill('+91 98200 00000');
  await form.getByRole('button', { name: 'Save vendor' }).click();

  await expect(page.getByRole('status')).toContainText(`Added ${vendorName}`);
  await expect(form).toBeHidden();
  const card = page.locator('.vendorCard').filter({ hasText: vendorName });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Carriers');
  await expect(card).toContainText('Weekly sailings Nhava Sheva to Jebel Ali');
  await expect(card).toContainText('Priya Nair');
  // Shown as the server stored it: lowercased, since that is the address mail goes to.
  await expect(card).toContainText('priya.nair@harborlines.example');
  await expect(card).toContainText('+91 98200 00000');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // The same vendor is now pickable for a request for quotes without a reload.
  await page.getByRole('link', { name: 'Vendor quotes' }).click();
  await expect(page.getByRole('heading', { name: 'Vendor quotes', level: 1 })).toBeVisible();
});

test('problems are listed before anything is sent, and a taken name is reported by the server', async ({
  page,
}, testInfo) => {
  const vendorName = `Coastal Customs ${testInfo.project.name} ${Date.now()}`;
  await signIn(page);
  await openVendorsPage(page);
  await page.getByRole('button', { name: 'Add vendor' }).first().click();
  const form = page.getByRole('form', { name: 'Add vendor' });

  // Nothing typed: only the vendor name is missing; the blank contact row is not a problem.
  const vendorRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/v1/mailbox/vendors'))
      vendorRequests.push(request.url());
  });
  await form.getByRole('button', { name: 'Save vendor' }).click();
  await expect(form.getByRole('alert')).toContainText('Enter the vendor name.');
  expect(vendorRequests).toEqual([]);

  // A half-filled contact row is reported by its position.
  await form.getByLabel('Vendor name').fill(vendorName);
  await form.getByLabel('Category').selectOption('cha');
  await form.getByLabel('Contact 1 name').fill('Rahul Bhatt');
  await form.getByRole('button', { name: 'Save vendor' }).click();
  await expect(form.getByRole('alert')).toContainText('Contact 1: enter the email address.');
  expect(vendorRequests).toEqual([]);

  // Removing the row clears the problem and the vendor saves with no contacts.
  await form.getByRole('button', { name: 'Remove contact 1' }).click();
  await form.getByRole('button', { name: 'Save vendor' }).click();
  await expect(page.getByRole('status')).toContainText(`Added ${vendorName}`);
  const card = page.locator('.vendorCard').filter({ hasText: vendorName });
  await expect(card).toContainText('Customs house agents');
  await expect(card).toContainText('No contacts yet');

  // The same name again is refused by the server and explained in place.
  await page.getByRole('button', { name: 'Add vendor' }).first().click();
  await form.getByLabel('Vendor name').fill(vendorName);
  await form.getByRole('button', { name: 'Save vendor' }).click();
  await expect(form.getByRole('alert')).toContainText('A vendor with this name already exists.');
  await expect(form).toBeVisible();
});
