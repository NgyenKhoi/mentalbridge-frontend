import { render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

import { Text, TextInput } from '@/components/Text'
import { resolveFont } from '@/theme/fonts'

const style = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as never) as Record<string, unknown>

describe('resolveFont', () => {
  it('snaps weights to the shipped static faces', async () => {
    expect(resolveFont({ role: 'sans', weight: 'bold' })).toBe(
      'PlusJakartaSans_700Bold',
    )
    expect(resolveFont({ role: 'sans', weight: '800' })).toBe(
      'PlusJakartaSans_800ExtraBold',
    )
    expect(resolveFont({ role: 'serif', weight: '800' })).toBe('Lora_700Bold')
    expect(resolveFont({ role: 'serif', weight: '300' })).toBe(
      'Lora_400Regular',
    )
    expect(resolveFont({ role: 'serif', italic: true, weight: '600' })).toBe(
      'Lora_500Medium_Italic',
    )
  })
})

describe('house Text', () => {
  it('defaults to sans and drops fontWeight', async () => {
    await render(<Text style={{ fontWeight: '600' }}>body</Text>)
    expect(style(screen.getByText('body'))).toEqual({
      fontFamily: 'PlusJakartaSans_600SemiBold',
    })
  })

  it('maps legacy serif aliases to Lora', async () => {
    await render(
      <>
        <Text style={{ fontFamily: 'ResourceSerif', fontWeight: '700' }}>
          a
        </Text>
        <Text style={{ fontFamily: 'ResourceSerifItalic' }}>b</Text>
        <Text style={{ fontFamily: 'serif' }}>c</Text>
      </>,
    )
    expect(style(screen.getByText('a')).fontFamily).toBe('Lora_700Bold')
    expect(style(screen.getByText('b')).fontFamily).toBe(
      'Lora_400Regular_Italic',
    )
    expect(style(screen.getByText('c')).fontFamily).toBe('Lora_400Regular')
  })

  it('renders a header in Lora unless the family is set', async () => {
    await render(
      <>
        <Text accessibilityRole="header">h1</Text>
        <Text
          accessibilityRole="header"
          style={{ fontFamily: 'DashboardSans' }}
        >
          h2
        </Text>
      </>,
    )
    expect(style(screen.getByText('h1')).fontFamily).toBe('Lora_600SemiBold')
    expect(style(screen.getByText('h2')).fontFamily).toBe(
      'PlusJakartaSans_400Regular',
    )
  })

  it('keeps the parent face for a nested Text without font style', async () => {
    await render(
      <Text style={{ fontFamily: 'DashboardSerif', fontWeight: '700' }}>
        <Text testID="plain">plain</Text>
        <Text testID="bold" style={{ fontWeight: '600' }}>
          bold
        </Text>
      </Text>,
    )
    expect(screen.getByTestId('plain').props.style).toBeUndefined()
    expect(style(screen.getByTestId('bold')).fontFamily).toBe(
      'Lora_600SemiBold',
    )
  })

  it('applies the same mapping to TextInput', async () => {
    await render(<TextInput testID="field" style={{ fontWeight: '500' }} />)
    expect(style(screen.getByTestId('field')).fontFamily).toBe(
      'PlusJakartaSans_500Medium',
    )
  })
})
