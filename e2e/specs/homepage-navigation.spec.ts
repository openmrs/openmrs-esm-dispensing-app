import { expect } from '@playwright/test';
import { test } from '../core';

test('Open Dispensing from the home page left nav', async ({ page }) => {
  const dispensingLink = page.getByRole('link', { name: 'Dispensing', exact: true });

  await test.step('When I go to the home page', async () => {
    await page.goto('/openmrs/spa/home');
    await expect(page).toHaveURL(/\/spa\/home\/service-queues/);
  });

  await test.step('Then I should see a Dispensing link in the left nav', async () => {
    await expect(dispensingLink).toBeVisible();
  });

  await test.step('When I click the Dispensing link', async () => {
    await dispensingLink.click();
  });

  await test.step('Then I should be on the dispensing dashboard', async () => {
    await expect(page).toHaveURL(/\/spa\/home\/dispensing$/);
    await expect(page.getByRole('tab', { name: /active prescriptions/i })).toBeVisible();
  });

  await test.step('And the Dispensing link should be highlighted', async () => {
    await expect(dispensingLink).toHaveClass(/active-left-nav-link/);
  });

  await test.step('When I click the Service queues link', async () => {
    await page.getByRole('link', { name: 'Service queues', exact: true }).click();
  });

  await test.step('Then the Dispensing link should no longer be highlighted', async () => {
    await expect(page).toHaveURL(/\/spa\/home\/service-queues/);
    await expect(dispensingLink).not.toHaveClass(/active-left-nav-link/);
  });
});
