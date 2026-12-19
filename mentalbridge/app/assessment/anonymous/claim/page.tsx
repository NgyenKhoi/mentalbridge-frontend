import AnonymousClaim from '@/features/assessment/components/AnonymousClaim'
import { requireCurrentAccount } from '@/lib/auth/dal'

import '../assessment.css'

export default async function AnonymousClaimPage() {
  await requireCurrentAccount(['USER'])
  return (
    <main className="anonymous-assessment">
      <div className="assessment-breathing-zone" aria-hidden="true" />
      <AnonymousClaim />
    </main>
  )
}
