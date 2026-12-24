import { fireEvent, render, screen } from '@testing-library/react-native'
import { useState } from 'react'
import { Pressable } from 'react-native'
import { Text } from '@/components/Text'
import { OwnerFeatureRoute } from './OwnerFeatureRoute'

let mockSession: { subject: string; role: string } | null = {
  subject: 'first',
  role: 'USER',
}
jest.mock('@/auth/session-context', () => ({
  useSession: () => ({ session: mockSession }),
}))
function Feature() {
  const [text, setText] = useState('Chưa chọn')
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => setText('Lựa chọn riêng của người trước')}
    >
      <Text>{text}</Text>
    </Pressable>
  )
}
it('discards screen drafts when the account changes and hides the wrong role', async () => {
  const view = await render(
    <OwnerFeatureRoute role="USER" component={Feature} />,
  )
  await fireEvent.press(screen.getByRole('button'))
  expect(screen.getByText('Lựa chọn riêng của người trước')).toBeOnTheScreen()
  mockSession = { subject: 'second', role: 'USER' }
  await view.rerender(<OwnerFeatureRoute role="USER" component={Feature} />)
  expect(screen.queryByText('Lựa chọn riêng của người trước')).toBeNull()
  expect(screen.getByText('Chưa chọn')).toBeOnTheScreen()
  mockSession = { subject: 'specialist', role: 'SPECIALIST' }
  await view.rerender(<OwnerFeatureRoute role="USER" component={Feature} />)
  expect(screen.queryByRole('button')).toBeNull()
})
