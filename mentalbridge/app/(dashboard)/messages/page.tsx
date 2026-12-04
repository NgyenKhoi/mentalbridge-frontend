import { Suspense } from 'react'

import MessagesWorkspace from '@/features/messages/MessagesWorkspace'
import './messages.css'

export default function MessagesPage() {
  return (
    <div className="ref-still" data-page-motion="off">
      <Suspense fallback={null}>
        <MessagesWorkspace />
      </Suspense>
    </div>
  )
}
