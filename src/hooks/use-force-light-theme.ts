'use client'

import { useLayoutEffect } from 'react'
import { applyTheme, THEME_IDS } from '@/lib/themes'

/**
 * Pins the document to the light theme for public pages (portal, share links),
 * regardless of the workshop user's own theme, which comes back when the page
 * unmounts.
 */
export function useForceLightTheme() {
  useLayoutEffect(() => {
    const root = document.documentElement
    const previous = THEME_IDS.filter((id) => root.classList.contains(id))

    root.setAttribute('data-force-theme', 'light')
    applyTheme(root, 'light')

    return () => {
      root.removeAttribute('data-force-theme')
      root.classList.remove(...THEME_IDS)
      root.classList.add(...previous)
    }
  }, [])
}
