'use client'

import { createContext, useContext, type ReactNode } from 'react'

const AccountIdContext = createContext<string | null>(null)

/** Lets browser storage be keyed to the signed-in account. */
export function AccountScope({
  accountId,
  children,
}: Readonly<{ accountId: string; children: ReactNode }>) {
  return <AccountIdContext value={accountId}>{children}</AccountIdContext>
}

export const useAccountId = () => useContext(AccountIdContext)
