import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { Animated } from 'react-native'

import { readMamStore, resetMamStore } from '@/mam/mam-store'

import { AchievementGarden, statusLabels } from './AchievementGarden'
import { achievements } from './reward-test-fixtures'

jest.mock('@/mam/use-reduced-motion', () => ({
  useReactiveReducedMotion: () => false,
}))

const accountId = 'garden-test-account'

describe('AchievementGarden', () => {
  beforeEach(() => resetMamStore())

  it('shows one accurate status and accessibility label for every status, with a closable detail sheet', async () => {
    const statuses = Object.keys(statusLabels) as (keyof typeof statusLabels)[]
    const items = statuses.map((status, index) => ({
      ...achievements.items[0]!,
      definitionId: `garden.${status}`,
      title: `Dấu mốc ${index}`,
      status,
    }))
    await render(<AchievementGarden items={items} accountId={accountId} />)
    for (const [index, status] of statuses.entries()) {
      expect(
        screen.getByRole('button', {
          name: `Dấu mốc ${index}, ${statusLabels[status]}`,
        }),
      ).toBeOnTheScreen()
      expect(screen.getAllByText(statusLabels[status])).toHaveLength(1)
    }
    fireEvent.press(
      screen.getByRole('button', {
        name: `Dấu mốc 2, ${statusLabels.SOURCE_UNAVAILABLE}`,
      }),
    )
    expect(
      await screen.findByRole('header', { name: 'Dấu mốc 2' }),
    ).toBeOnTheScreen()
    fireEvent.press(
      screen.getAllByRole('button', { name: 'Đóng chi tiết' })[0]!,
    )
    await waitFor(() =>
      expect(screen.queryByRole('header', { name: 'Dấu mốc 2' })).toBeNull(),
    )
  })

  it('sprouts only an achievement earned after the initial visit, once across remounts', async () => {
    const sproutAccount = `garden-sprout-${Date.now()}`
    const sequence = jest.spyOn(Animated, 'sequence')
    sequence.mockClear()
    const initial = [
      achievements.items[0]!,
      { ...achievements.items[1]!, status: 'UNEARNED' as const },
    ]
    const view = await render(
      <AchievementGarden items={initial} accountId={sproutAccount} />,
    )
    await waitFor(() =>
      expect(
        readMamStore(`mentalbridge_achievement_seen:${sproutAccount}`),
      ).not.toBeNull(),
    )
    expect(sequence).not.toHaveBeenCalled()
    const earned = [
      { ...initial[0]! },
      { ...initial[1]!, status: 'EARNED' as const },
    ]
    await view.rerender(
      <AchievementGarden items={earned} accountId={sproutAccount} />,
    )
    await waitFor(() => expect(sequence).toHaveBeenCalledTimes(1))
    await view.unmount()
    await render(<AchievementGarden items={earned} accountId={sproutAccount} />)
    await waitFor(() => expect(sequence).toHaveBeenCalledTimes(1))
    sequence.mockRestore()
  })
})
