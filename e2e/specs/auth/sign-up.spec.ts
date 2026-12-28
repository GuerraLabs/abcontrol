import { expect, type Page, test } from '@playwright/test'
import { linkIn, waitForMail } from '../../support/mail'

/**
 * How people arrive: a stranger, and a colleague who was invited into the
 * workshop that exists.
 *
 * Accounts come from an invitation, so sign-up is closed to the stranger, who
 * is sent to sign in. The colleague's path is the one that matters.
 *
 * Both start signed out. The colleague follows the link out of the invitation
 * mail itself, caught by the harness's mail sink, so the address the app
 * writes into that mail is under test as much as the sign-up page is.
 */

test.use({ storageState: { cookies: [], origins: [] } })

const stamp = Date.now()

async function fillSignUp(page: Page, name: string, email: string, password: string) {
  await page.locator('#name').fill(name)
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password)
  await page.locator('#terms').click()
  await page.getByRole('button', { name: /create account/i }).click()
}

test('a stranger cannot create an account, and is sent to sign in', async ({ page }) => {
  await page.goto('/auth/sign-up')
  await page.waitForURL(/\/auth\/sign-in/)
  await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible()
  await expect(page.locator('a[href*="/auth/sign-up"]')).toHaveCount(0)
})

test('an invited colleague signs up straight into the workshop', async ({ page, browser }) => {
  const invitee = `e2e-colleague-${stamp}@example.com`

  // The owner sends the invitation from the team page.
  const owner = await browser.newContext({ storageState: 'e2e/.auth/owner.json' })
  const ownerPage = await owner.newPage()
  await ownerPage.goto('/settings/team')
  await ownerPage.getByRole('button', { name: 'Add', exact: true }).click()
  await ownerPage.getByText('Someone in the office').click()
  await ownerPage.locator('#member-email').fill(invitee)
  // The form will not send an invitation with no role chosen. This spec is
  // about the sign-up, so the colleague gets the one choice every workshop
  // has, whatever roles it has made.
  const dialog = ownerPage.getByRole('dialog').filter({ has: ownerPage.locator('#member-email') })
  await dialog.getByRole('combobox').click()
  await ownerPage.getByRole('option', { name: 'No role', exact: true }).click()
  await ownerPage.getByRole('button', { name: 'Invite', exact: true }).click()
  await expect(ownerPage.getByText(invitee).first()).toBeVisible()
  await owner.close()

  // The invitation is a mail with a link in it, and nothing else. An app that
  // records the invitation but posts a link nobody can follow has failed at
  // the only part the colleague ever sees.
  const invitation = await waitForMail(invitee)
  const link = linkIn(invitation, /\/auth\/sign-up\?invite=/)

  await page.goto(link)
  await fillSignUp(page, 'E2E Colleague', invitee, `E2e-pass-${stamp}`)

  // No onboarding: they land in the workshop that invited them.
  await page.waitForURL((url) => !/^\/(auth|onboarding)/.test(url.pathname), { timeout: 30_000 })
  await expect(page.getByText('Demo Auto Workshop').first()).toBeVisible()
})
