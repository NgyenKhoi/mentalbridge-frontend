import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Screen } from '@/components/Screen'

export function NotificationSurface({
  embedded = false,
  children,
  header,
}: Readonly<{ embedded?: boolean; children: ReactNode; header?: ReactNode }>) {
  if (!embedded)
    return (
      <Screen clearSafetyButton header={header}>
        {children}
      </Screen>
    )
  return (
    <View style={styles.container}>
      {header}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {children}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, minHeight: 0, backgroundColor: '#F6F9F7' },
  content: { padding: 16, paddingBottom: 24 },
})
