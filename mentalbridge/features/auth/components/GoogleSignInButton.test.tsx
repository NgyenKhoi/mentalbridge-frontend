import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import GoogleSignInButton from './GoogleSignInButton'

describe('GoogleSignInButton', () => {
  it('starts Google sign-in once and recovers when the page returns from the back-forward cache', () => {
    render(<GoogleSignInButton />)
    const link = screen.getByRole('link', { name: 'Tiếp tục với Google' })
    expect(link).toHaveAttribute('href', '/api/identity/google/start')

    // A new-tab click leaves this page in place, so it must not lock the button.
    fireEvent.click(link, { ctrlKey: true })
    expect(link).toHaveAttribute('aria-busy', 'false')

    // jsdom does not navigate; the second click must be swallowed while the first is pending.
    fireEvent.click(link)
    expect(link).toHaveAccessibleName('Đang mở Google…')
    expect(link).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Đang mở Google…')
    const second = new MouseEvent('click', { bubbles: true, cancelable: true })
    link.dispatchEvent(second)
    expect(second.defaultPrevented).toBe(true)

    act(() => {
      const restored = new Event('pageshow') as PageTransitionEvent
      Object.defineProperty(restored, 'persisted', { value: true })
      window.dispatchEvent(restored)
    })
    expect(link).toHaveAccessibleName('Tiếp tục với Google')
    expect(link).toHaveAttribute('aria-busy', 'false')
  })
})
