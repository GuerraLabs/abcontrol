/** The portal, share links and bookings are light whatever theme the viewer uses. */
import { render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import PortalLayout from '@/app/(public)/portal/layout'
import ShareLayout from '@/app/(public)/share/layout'

const root = document.documentElement

afterEach(() => {
  root.className = ''
})

describe('public pages', () => {
  it.each([
    ['share links', ShareLayout],
    ['the portal', PortalLayout],
  ])('are light on %s, and give the dark theme back on leaving', (_page, Layout) => {
    root.className = 'dark font-sans'
    const { unmount, getByText } = render(<Layout>page</Layout>)
    expect(getByText('page')).toBeInTheDocument()
    expect(root).toHaveClass('light', 'font-sans')
    expect(root).not.toHaveClass('dark')

    unmount()
    expect(root).toHaveClass('dark', 'font-sans')
    expect(root).not.toHaveClass('light')
    expect(root).not.toHaveAttribute('data-force-theme')
  })
})
