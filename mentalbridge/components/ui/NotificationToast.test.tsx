import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { NotificationToast } from './NotificationToast'
import type { ToastItem } from './toast-types'

const item = (patch: Partial<ToastItem>): ToastItem => ({
  id: 't1',
  title: 'Một bông hoa vừa nở',
  tone: 'celebrate',
  duration: 4500,
  action: { label: 'Xem hoa', href: '/achievements?highlight=a' },
  ...patch,
})

describe('NotificationToast', () => {
  it('shows a flower icon for the celebrate tone', () => {
    const { container } = render(
      <NotificationToast items={[item({})]} onDismiss={vi.fn()} />,
    )
    expect(container.querySelector('svg.lucide-flower-2')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'celebrate')
  })

  it('shows the arrow only for links that leave the app', () => {
    const { container, rerender } = render(
      <NotificationToast items={[item({})]} onDismiss={vi.fn()} />,
    )
    expect(screen.getByRole('link', { name: 'Xem hoa' })).toBeInTheDocument()
    expect(container).not.toHaveTextContent('↗')
    rerender(
      <NotificationToast
        items={[
          item({ action: { label: 'Mở', href: 'https://example.com/x' } }),
        ]}
        onDismiss={vi.fn()}
      />,
    )
    expect(container).toHaveTextContent('↗')
  })
})
