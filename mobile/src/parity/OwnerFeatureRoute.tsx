import type { ComponentType } from 'react'
import { useSession } from '@/auth/session-context'

// A new account gets new screen state as well as a new query scope.
export function OwnerFeatureRoute({
  role,
  component: Feature,
}: {
  role: 'USER' | 'SPECIALIST'
  component: ComponentType
}) {
  const { session } = useSession()
  return session?.role === role ? <Feature key={session.subject} /> : null
}
