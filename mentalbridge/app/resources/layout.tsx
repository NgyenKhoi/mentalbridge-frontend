import AuthenticatedShell from '@/components/AuthenticatedShell'
import { AccountScope } from '@/features/auth/components/AccountScope'
import { resolveWorkspaces } from '@/features/auth/model/workspace'
import { MamDockSlot } from '@/features/mam/MamDockSlot'
import { requireCurrentAccount } from '@/lib/auth/dal'

import '../(dashboard)/dashboard.css'
import '../(dashboard)/subscription/subscription.css'
import '../(dashboard)/dashboard-shell.css'

export default async function ResourcesLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const account = await requireCurrentAccount(['USER'])

  return (
    <AccountScope key={account.accountId} accountId={account.accountId}>
      <AuthenticatedShell workspaces={resolveWorkspaces(account.roles) ?? []}>
        {children}
        <MamDockSlot accountId={account.accountId} />
      </AuthenticatedShell>
    </AccountScope>
  )
}
