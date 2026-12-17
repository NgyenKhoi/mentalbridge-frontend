import AnonymousClaim from '@/features/assessment/components/AnonymousClaim'
import { requireCurrentAccount } from '@/lib/auth/dal'

export default async function AnonymousClaimPage() {
  await requireCurrentAccount(['USER'])
  return (
    <main className="anonymous-assessment">
      <AnonymousClaim />
    </main>
  )
}
