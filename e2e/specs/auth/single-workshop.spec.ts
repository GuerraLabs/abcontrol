import { expect, test } from '@playwright/test'
import { organizationCount } from '../../support/db'
import { settle } from '../../support/hydration'

/**
 * Only a super admin creates companies.
 *
 * The seeded owner is not one: they are offered no "Add New Company", and the
 * onboarding page opens no second workshop for them. How many workshops a
 * licence allows is held in src/__tests__/lib/features.test.ts, and who may
 * create one in src/__tests__/lib/workshop-creation.test.ts.
 */

test('the owner of a workshop cannot add another company', async ({ page }) => {
  const workshops = await organizationCount()
  expect(workshops, 'the install already has its workshop').toBeGreaterThanOrEqual(1)

  await page.goto('/settings/company')
  await settle(page)
  await expect(page.locator('#workshopName, #name').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add New Company' })).toHaveCount(0)

  await page.goto('/onboarding')
  await expect(page.locator('#workshopName')).toHaveCount(0)
  expect(await organizationCount()).toBe(workshops)
})
