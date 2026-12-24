import type { components } from '@/contracts/journal.generated'
import { browserApiClient } from '@/lib/api/browser-client'

// The BFF's own 9 s upstream deadline plus a margin: past it Mầm says her template line.
const JOURNAL_REPLY_WAIT_MS = 9_500

export type MamJournalReply = components['schemas']['JournalReplyResponse']

/** Mầm's reply to the entry just saved (D4); null on any failure, which reads as "use the template". */
export async function getMamJournalReply(
  journalId: string,
): Promise<MamJournalReply | null> {
  try {
    const { data } = await browserApiClient.post<MamJournalReply>(
      '/mam/journal-reply',
      { journalId },
      { signal: AbortSignal.timeout(JOURNAL_REPLY_WAIT_MS) },
    )
    return data?.delivery === 'GENERATED' && typeof data.text === 'string'
      ? data
      : data?.delivery === 'TEMPLATE'
        ? data
        : null
  } catch {
    return null
  }
}
