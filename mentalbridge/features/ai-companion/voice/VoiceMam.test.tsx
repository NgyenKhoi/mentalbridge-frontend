import { render, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { VoiceMam } from './VoiceMam'

vi.mock('@/features/mam/MamCharacter', () => ({
  MamCharacter: (props: { behavior: string }) => (
    <div data-testid="mam" data-behavior={props.behavior} />
  ),
}))
vi.mock('@/features/mam/mam-preferences', () => ({
  useMamPreferences: () => ({ motionOff: false }),
}))
vi.mock('@/lib/animations/use-reduced-motion', () => ({
  useReactiveReducedMotion: () => false,
}))

const stage = (container: HTMLElement) =>
  container.firstElementChild as HTMLElement

describe('VoiceMam voice meter', () => {
  it('talks as soon as the voice is heard, even before the speaking hint', async () => {
    let loud = 0.5
    const { container } = render(
      <VoiceMam
        behavior="thinking"
        level={() => loud}
        dimmed={false}
        muted={false}
      />,
    )
    await waitFor(() =>
      expect(stage(container)).toHaveAttribute('data-voicing', 'true'),
    )
    expect(stage(container)).toHaveAttribute('data-mam-behavior', 'speaking')
    expect(
      Number(stage(container).style.getPropertyValue('--voice-level')),
    ).toBeGreaterThan(0)

    loud = 0
    await waitFor(
      () => expect(stage(container)).toHaveAttribute('data-voicing', 'false'),
      { timeout: 2000 },
    )
    expect(stage(container)).toHaveAttribute('data-mam-behavior', 'thinking')
  })

  it('keeps the state-driven pose while the meter has heard nothing', () => {
    const { container } = render(
      <VoiceMam
        behavior="speaking"
        level={() => 0}
        dimmed={false}
        muted={false}
      />,
    )
    expect(stage(container)).toHaveAttribute('data-mam-behavior', 'speaking')
  })
})
