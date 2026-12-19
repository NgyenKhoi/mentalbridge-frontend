import AnonymousScreening from '@/features/assessment/components/AnonymousScreening'

import './assessment.css'

export default function AnonymousAssessment() {
  return (
    <main className="anonymous-assessment">
      <div className="assessment-breathing-zone" aria-hidden="true" />
      <AnonymousScreening />
    </main>
  )
}
