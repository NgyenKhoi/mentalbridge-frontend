import { fireEvent, render, screen } from '@testing-library/react-native'
import { Text } from '@/components/Text'

import { PressableScale } from '@/components/PressableScale'

import { MamCard } from './MamCard'
import { mamSummonBus, type MamSummonRequest } from './mam-summon-request'

const card = { kind: 'resources.card', context: { resourceId: 'r-1' } } as const

function heard() {
  const requests: MamSummonRequest[] = []
  const stop = mamSummonBus.subscribe((request) => requests.push(request))
  return { requests, stop }
}

describe('MamCard and the pressables inside it', () => {
  it('summons Mầm on a long-press of an inner tile, and the tap still opens it', async () => {
    const onPress = jest.fn()
    const { requests, stop } = heard()
    await render(
      <MamCard target={card}>
        <PressableScale
          testID="tile"
          accessibilityRole="button"
          onPress={onPress}
        >
          <Text>Bài đọc</Text>
        </PressableScale>
      </MamCard>,
    )
    await fireEvent(screen.getByTestId('tile'), 'longPress')
    expect(requests).toHaveLength(1)
    expect(requests[0]?.target.kind).toBe('resources.card')
    expect(requests[0]?.intent).toBe('EXPLAIN')

    await fireEvent.press(screen.getByTestId('tile'))
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(requests).toHaveLength(1)
    stop()
  })

  it('leaves an inner long-press of its own alone', async () => {
    const own = jest.fn()
    const { requests, stop } = heard()
    await render(
      <MamCard target={card}>
        <PressableScale
          testID="tile"
          onPress={() => undefined}
          onLongPress={own}
        >
          <Text>Bài đọc</Text>
        </PressableScale>
      </MamCard>,
    )
    await fireEvent(screen.getByTestId('tile'), 'longPress')
    expect(own).toHaveBeenCalledTimes(1)
    expect(requests).toHaveLength(0)
    stop()
  })

  it('does not summon from a card without a target (a safety state)', async () => {
    const { requests, stop } = heard()
    await render(
      <MamCard target={null}>
        <PressableScale testID="tile" onPress={() => undefined}>
          <Text>Bài đọc</Text>
        </PressableScale>
      </MamCard>,
    )
    await fireEvent(screen.getByTestId('tile'), 'longPress')
    expect(requests).toHaveLength(0)
    stop()
  })
})
