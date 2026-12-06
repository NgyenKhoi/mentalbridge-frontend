import { fireEvent, render, screen } from '@testing-library/react-native'
import { StyleSheet, Text } from 'react-native'

import { useSafetyButtonLift } from '@/crisis-support/safety-button-lift'
import { MAM_DOCK_SPACE, MamDockSpace } from '@/mam/mam-dock-space'

import { Screen } from './Screen'

function Probe() {
  return <Text>{`lift:${useSafetyButtonLift()}`}</Text>
}

const layout = (height: number) => ({
  nativeEvent: { layout: { height, width: 360, x: 0, y: 0 } },
})

describe('Screen safety button lift', () => {
  it('lifts by the footer height and resets when the screen unmounts', async () => {
    const page = (withScreen: boolean) => (
      <>
        <Probe />
        {withScreen && (
          <Screen footer={<Text>Gửi</Text>}>
            <Text>Nội dung</Text>
          </Screen>
        )}
      </>
    )
    const view = await render(page(true))
    await fireEvent(screen.getByText('Gửi').parent!, 'layout', layout(84))
    expect(screen.getByText('lift:84')).toBeOnTheScreen()
    await view.rerender(page(false))
    expect(screen.getByText('lift:0')).toBeOnTheScreen()
  })

  it('leaves the lift at 0 for a screen without a footer', async () => {
    await render(
      <>
        <Probe />
        <Screen>
          <Text>Nội dung</Text>
        </Screen>
      </>,
    )
    expect(screen.getByText('lift:0')).toBeOnTheScreen()
  })

  it('keeps a header outside the scrolling content', async () => {
    await render(
      <Screen layout="bleed" header={<Text>Tiêu đề</Text>}>
        <Text>Nội dung</Text>
      </Screen>,
    )
    const header = screen.getByText('Tiêu đề')
    const body = screen.getByText('Nội dung')
    expect(header.parent).toBe(body.parent?.parent?.parent?.parent)
  })
})

describe('Screen dock space', () => {
  // Text, reading column, content container, then the scroll view itself.
  const bottom = () =>
    StyleSheet.flatten(
      screen.getByText('Nội dung').parent?.parent?.parent?.props
        .contentContainerStyle,
    ).paddingBottom

  it('leaves room under the last row where the Mầm dock shows', async () => {
    await render(
      <MamDockSpace.Provider value>
        <Screen>
          <Text>Nội dung</Text>
        </Screen>
      </MamDockSpace.Provider>,
    )
    expect(bottom()).toBe(MAM_DOCK_SPACE)
  })

  it('adds no dock room on a route where she is hidden', async () => {
    await render(
      <Screen>
        <Text>Nội dung</Text>
      </Screen>,
    )
    expect(bottom()).toBeUndefined()
  })
})
