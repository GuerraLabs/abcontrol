/**
 * The super admin's two dialogs: making a user, and putting one in a workshop.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const actions = vi.hoisted(() => ({
  createPlatformUser: vi.fn(),
  addUserToOrganization: vi.fn(),
  getOrganizationRoles: vi.fn(),
  getOrganizationRows: vi.fn(),
  getUserRows: vi.fn(),
}))
vi.mock('@/features/admin/Actions/createPlatformUser', () => ({
  createPlatformUser: actions.createPlatformUser,
}))
vi.mock('@/features/admin/Actions/addUserToOrganization', () => ({
  addUserToOrganization: actions.addUserToOrganization,
}))
vi.mock('@/features/admin/Actions/getOrganizationRoles', () => ({
  getOrganizationRoles: actions.getOrganizationRoles,
}))
vi.mock('@/features/admin/Actions/getOrganizationRows', () => ({
  getOrganizationRows: actions.getOrganizationRows,
}))
vi.mock('@/features/admin/Actions/getUserRows', () => ({ getUserRows: actions.getUserRows }))

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

import { AddMembershipDialog } from '@/features/admin/Components/AddMembershipDialog'
import { CreateUserDialog } from '@/features/admin/Components/CreateUserDialog'

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.hasPointerCapture = vi.fn(() => false)
  Element.prototype.releasePointerCapture = vi.fn()
  globalThis.ResizeObserver ??= class {
    observe = vi.fn()
    unobserve = vi.fn()
    disconnect = vi.fn()
  } as never
})

beforeEach(() => {
  vi.resetAllMocks()
  actions.getOrganizationRows.mockResolvedValue({
    success: true,
    data: {
      rows: [
        { id: 'org-1', name: 'Nordmann Bil' },
        { id: 'org-2', name: 'Fjord Marine' },
      ],
    },
  })
  actions.getUserRows.mockResolvedValue({
    success: true,
    data: { rows: [{ id: 'kari', name: 'Kari', email: 'kari@example.com' }] },
  })
  actions.getOrganizationRoles.mockResolvedValue({
    success: true,
    data: [{ id: 'desk', name: 'Front desk' }],
  })
  actions.createPlatformUser.mockResolvedValue({ success: true, data: { id: 'new', name: 'Kari' } })
  actions.addUserToOrganization.mockResolvedValue({ success: true, data: {} })
})

function show(ui: ReactNode) {
  const actor = userEvent.setup({ pointerEventsCheck: 0 })
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)
  return actor
}

type Actor = ReturnType<typeof show>

/** The field's own typing is not what is tested, and key by key it is slow. */
function fill(field: string, value: string) {
  fireEvent.change(screen.getByLabelText(field), { target: { value } })
}

async function choose(actor: Actor, field: string, option: RegExp | string) {
  await actor.click(screen.getByRole('combobox', { name: field }))
  await actor.click(await screen.findByRole('option', { name: option }))
}

describe('creating a user', () => {
  async function open() {
    const actor = show(<CreateUserDialog />)
    await actor.click(screen.getByRole('button', { name: 'Create user' }))
    const dialog = await screen.findByRole('dialog')
    return { actor, submit: () => within(dialog).getByRole('button', { name: 'Create user' }) }
  }

  it('says what is missing and sends nothing', async () => {
    const { actor, submit } = await open()
    await actor.click(submit())

    expect(screen.getByText('Enter a name.')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
    expect(screen.getByText('The password must be 8 to 128 characters.')).toBeInTheDocument()
    expect(actions.createPlatformUser).not.toHaveBeenCalled()
  })

  it('makes one without a workshop, with a generated password, and opens it', async () => {
    const { actor, submit } = await open()
    fill('Name', 'Kari')
    fill('Email', 'kari@example.com')
    await actor.click(screen.getByRole('button', { name: 'Generate password' }))
    const password = (screen.getByLabelText('Initial password') as HTMLInputElement).value
    expect(password).toMatch(/^[A-Za-z2-9]{16}$/)
    await actor.click(submit())

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/admin/users/new'))
    expect(actions.createPlatformUser).toHaveBeenCalledWith({
      name: 'Kari',
      email: 'kari@example.com',
      password,
      membership: undefined,
    })
  })

  it('asks for a role once a workshop is picked, and offers that workshop’s own', async () => {
    const { actor, submit } = await open()
    fill('Name', 'Kari')
    fill('Email', 'kari@example.com')
    fill('Initial password', 'test-only-password')
    await choose(actor, 'Organization (optional)', 'Nordmann Bil')
    await actor.click(submit())
    expect(screen.getByText('Choose a role in the organization.')).toBeInTheDocument()
    expect(actions.createPlatformUser).not.toHaveBeenCalled()

    await choose(actor, 'Role', 'Front desk')
    await actor.click(submit())
    await waitFor(() =>
      expect(actions.createPlatformUser).toHaveBeenCalledWith(
        expect.objectContaining({
          membership: { organizationId: 'org-1', role: 'member', roleId: 'desk' },
        })
      )
    )
  })

  it('keeps what was typed when the server refuses', async () => {
    actions.createPlatformUser.mockResolvedValue({ success: false, error: 'Taken' })
    const { actor, submit } = await open()
    fill('Name', 'Kari')
    fill('Email', 'kari@example.com')
    fill('Initial password', 'test-only-password')
    await actor.click(submit())

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Taken'))
    expect(screen.getByLabelText('Email')).toHaveValue('kari@example.com')
    expect(router.push).not.toHaveBeenCalled()
  })
})

describe('adding to a workshop', () => {
  it('from a user: picks the workshop, and not one they are in already', async () => {
    const actor = show(
      <AddMembershipDialog user={{ id: 'ola', name: 'Ola' }} memberIds={['org-1']} />
    )
    await actor.click(screen.getByRole('button', { name: 'Add to organization' }))
    await actor.click(await screen.findByRole('combobox', { name: 'Organization' }))
    expect(await screen.findByRole('option', { name: /Nordmann Bil/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
    await actor.click(screen.getByRole('option', { name: 'Fjord Marine' }))
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled()

    await choose(actor, 'Role', 'Admin')
    await actor.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(router.refresh).toHaveBeenCalled())
    expect(actions.addUserToOrganization).toHaveBeenCalledWith({
      userId: 'ola',
      membership: { organizationId: 'org-2', role: 'admin' },
    })
  })

  it('from a workshop: searches the users on the server and picks one', async () => {
    const actor = show(
      <AddMembershipDialog organization={{ id: 'org-1', name: 'Nordmann Bil' }} memberIds={[]} />
    )
    await actor.click(screen.getByRole('button', { name: 'Add member' }))
    await actor.click(await screen.findByRole('combobox', { name: 'User' }))
    await actor.type(screen.getByPlaceholderText('Search by name or email...'), 'kari')
    await waitFor(() => expect(actions.getUserRows).toHaveBeenCalledWith({ search: 'kari' }))
    await actor.click(await screen.findByRole('option', { name: /kari@example.com/ }))
    await choose(actor, 'Role', 'Member without a role')
    expect(screen.getByText(/cannot open anything until/)).toBeInTheDocument()

    await actor.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() =>
      expect(actions.addUserToOrganization).toHaveBeenCalledWith({
        userId: 'kari',
        membership: { organizationId: 'org-1', role: 'member' },
      })
    )
  })
})
