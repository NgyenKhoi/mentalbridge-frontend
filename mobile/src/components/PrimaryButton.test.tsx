import { render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

import { PrimaryButton } from '@/components/PrimaryButton'

const flat = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(
    typeof node.props.style === 'function'
      ? (node.props.style as (s: { pressed: boolean }) => never)({
          pressed: false,
        })
      : (node.props.style as never),
  ) as Record<string, unknown>

describe('PrimaryButton sizing roles', () => {
  it.each([
    ['primary', 48],
    ['secondary', 40],
    ['compact', 36],
  ] as const)('%s role is %i high and hugs its label', async (size, height) => {
    await render(
      <PrimaryButton
        label="Lưu"
        onPress={() => undefined}
        size={size}
        tone="light"
      />,
    )
    const style = flat(screen.getByRole('button'))
    expect(style.minHeight).toBe(height)
    expect(style.alignSelf).toBe('flex-start')
  })

  it('stretches only with fullWidth and gives compact a hitSlop to 48', async () => {
    await render(
      <>
        <PrimaryButton
          label="Rộng"
          onPress={() => undefined}
          size="primary"
          fullWidth
        />
        <PrimaryButton label="Nhỏ" onPress={() => undefined} size="compact" />
      </>,
    )
    expect(flat(screen.getByLabelText('Rộng')).alignSelf).toBe('stretch')
    expect(screen.getByLabelText('Nhỏ').props.hitSlop).toEqual({
      top: 6,
      bottom: 6,
      left: 4,
      right: 4,
    })
  })
})
