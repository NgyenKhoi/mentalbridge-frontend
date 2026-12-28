import { ApiError } from '@/api/api-error'
import { ChatSession } from './chat-session'
import {
  appointmentId,
  eligibility,
  fixtureApi,
  message,
  specialist,
  TestSocket,
  user,
  uuid,
} from './chat-fixtures'

const flush = async () => {
  for (let index = 0; index < 30; index++) await Promise.resolve()
}
function setup(role: 'USER' | 'SPECIALIST' = 'USER') {
  const api = fixtureApi()
  const sockets: TestSocket[] = []
  const factory = jest.fn(() => {
    const socket = new TestSocket()
    sockets.push(socket)
    return socket
  })
  const session = new ChatSession({
    api,
    factory,
    subject: role === 'USER' ? user : specialist,
    role,
    appointmentId,
    uuid,
  })
  return { api, sockets, factory, session }
}
async function ready(
  value: ReturnType<typeof setup>,
  role: 'USER' | 'SPECIALIST' = 'USER',
) {
  value.session.start()
  await flush()
  value.sockets.at(-1)!.ready(role === 'USER' ? user : specialist, role)
  await flush()
  expect(value.session.snapshot().phase).toBe('ready')
}
beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())
it('evidence failure after persistence remains unconfirmed and is reconciled from history', async () => {
  const value = setup()
  await ready(value)
  value.sockets[0]!.respond = (command, callback) =>
    callback({
      schemaVersion: 1,
      commandId: command.commandId,
      correlationId: command.correlationId,
      code: 'CHAT_EVIDENCE_UNAVAILABLE',
      message: 'safe',
      retryable: true,
    })
  await value.session.send('synthetic evidence outage')
  expect(value.session.snapshot().pending[0]?.state).toBe('unconfirmed')
  value.session.stop()
})
it('recovers missed pages to the prior accepted boundary', async () => {
  const value = setup()
  const older = message()
  jest
    .mocked(value.api.history)
    .mockResolvedValue({ items: [older], nextCursor: null, hasMore: false })
  await ready(value)
  value.sockets[0]!.event('disconnect', undefined)
  const missed = message({ sentAt: '2026-10-11T10:05:00Z' })
  jest
    .mocked(value.api.history)
    .mockResolvedValueOnce({
      items: [missed],
      nextCursor: 'next-page',
      hasMore: true,
    })
    .mockResolvedValueOnce({ items: [older], nextCursor: null, hasMore: false })
  jest.advanceTimersByTime(500)
  await flush()
  value.sockets[1]!.ready()
  await flush()
  expect(value.api.history).toHaveBeenCalledWith('next-page')
  expect(value.session.snapshot().messages).toEqual([older, missed])
  value.session.stop()
})
it.each([
  new ApiError({ code: 'NETWORK_ERROR', message: 'Offline' }),
  new ApiError({ code: 'REQUEST_TIMEOUT', message: 'Timed out' }),
  new ApiError({ code: 'HTTP_503', message: 'Unavailable', status: 503 }),
])('keeps the cursor and allows retry on $code', async (error) => {
  const value = setup()
  const first = message()
  const older = message({ sentAt: '2026-10-11T09:02:00Z' })
  const history = jest.mocked(value.api.history)
  history.mockResolvedValueOnce({
    items: [first],
    nextCursor: 'older',
    hasMore: true,
  })
  await ready(value)
  history.mockRejectedValueOnce(error).mockResolvedValueOnce({
    items: [older, first],
    nextCursor: null,
    hasMore: false,
  })

  await value.session.loadOlder()
  expect(value.session.snapshot()).toMatchObject({
    phase: 'ready',
    messages: [first],
    nextCursor: 'older',
    olderFailed: true,
  })
  await value.session.loadOlder()
  expect(history.mock.calls.slice(-2)).toEqual([['older'], ['older']])
  expect(value.session.snapshot()).toMatchObject({
    messages: [older, first],
    nextCursor: null,
    olderFailed: false,
  })
  value.session.stop()
})

it.each([
  [
    new ApiError({
      code: 'CHAT_CONTRACT_MISMATCH',
      message: 'Invalid response',
      status: 502,
    }),
    'CHAT_CONTRACT_MISMATCH',
  ],
  [
    new ApiError({
      code: 'CHAT_HISTORY_RECOVERY_INCOMPLETE',
      message: 'Incomplete',
      status: 503,
    }),
    'CHAT_HISTORY_RECOVERY_INCOMPLETE',
  ],
  [new Error('Unexpected client error'), 'CHAT_CONTRACT_MISMATCH'],
] as const)(
  'fails closed on an older history error with issue %s',
  async (error, issue) => {
    const value = setup()
    const history = jest.mocked(value.api.history)
    history.mockResolvedValueOnce({
      items: [message()],
      nextCursor: 'older',
      hasMore: true,
    })
    await ready(value)
    history.mockRejectedValueOnce(error)
    await value.session.loadOlder()
    expect(value.session.snapshot()).toMatchObject({
      phase: 'blocked',
      issue,
      olderFailed: false,
    })
    expect(value.sockets[0]!.disconnect).toHaveBeenCalled()
    value.session.stop()
  },
)

it('clears history and its cursor when the older page returns 403', async () => {
  const value = setup()
  const history = jest.mocked(value.api.history)
  history.mockResolvedValueOnce({
    items: [message()],
    nextCursor: 'older',
    hasMore: true,
  })
  await ready(value)
  history.mockRejectedValueOnce(
    new ApiError({ code: 'ACCESS_DENIED', message: 'Denied', status: 403 }),
  )
  await value.session.loadOlder()
  expect(value.session.snapshot()).toMatchObject({
    phase: 'blocked',
    messages: [],
    nextCursor: null,
    accessLost: true,
    olderFailed: false,
  })
  await value.session.loadOlder()
  expect(history).toHaveBeenCalledTimes(2)
  value.session.stop()
})

it.each([401, 403])(
  'discards an older history page returned after access is revoked with %s',
  async (status) => {
    const value = setup()
    const history = jest.mocked(value.api.history)
    history.mockResolvedValueOnce({
      items: [message()],
      nextCursor: 'older',
      hasMore: true,
    })
    await ready(value)
    let finishPage!: (
      page: Awaited<ReturnType<typeof value.api.history>>,
    ) => void
    history.mockReturnValueOnce(
      new Promise((resolve) => {
        finishPage = resolve
      }),
    )
    const pendingPage = value.session.loadOlder()
    await flush()
    expect(history).toHaveBeenLastCalledWith('older')

    const readAuthority = jest.mocked(value.api.eligibility)
    readAuthority.mockRejectedValueOnce(
      new ApiError({ code: 'ACCESS_LOST', status, message: 'Denied' }),
    )
    await value.session.refresh()
    expect(value.session.snapshot().messages).toEqual([])

    readAuthority.mockRejectedValueOnce(new Error('Offline'))
    await value.session.refresh()
    expect(value.session.snapshot().messages).toEqual([])

    readAuthority.mockResolvedValue(eligibility)
    await value.session.refresh()
    await flush()
    expect(value.session.snapshot().phase).toBe('connecting')
    finishPage({
      items: [message({ content: 'Private history from before revocation' })],
      nextCursor: 'old-next',
      hasMore: true,
    })
    await pendingPage

    expect(value.session.snapshot()).toMatchObject({
      messages: [],
      nextCursor: null,
    })
    value.session.stop()
  },
)
it('a delayed send decision cannot override a newer authoritative closed state', async () => {
  const value = setup()
  await ready(value)
  let resolveDecision: ((decision: typeof eligibility) => void) | undefined
  jest.mocked(value.api.eligibility).mockImplementation((operation) =>
    operation === 'SEND'
      ? new Promise((resolve) => {
          resolveDecision = resolve
        })
      : Promise.resolve({
          ...eligibility,
          phase: 'ENDED_PROCESSING',
          subscribeAllowed: false,
          sendAllowed: false,
          checkInAllowed: false,
        }),
  )
  const send = value.session.send('must not dispatch')
  await flush()
  await value.session.refresh()
  resolveDecision?.({ ...eligibility })
  await flush()
  expect(await send).toBe(false)
  expect(
    value.sockets[0]!.commands.some(
      (item) => item.commandType === 'message.send',
    ),
  ).toBe(false)
  expect(value.session.snapshot().eligibility?.sendAllowed).not.toBe(true)
  value.session.stop()
})
it.each(['send first', 'poll first'])(
  'poll overlapping a send neither drops the message nor closes the socket (%s)',
  async (order) => {
    const value = setup()
    await ready(value)
    const reads: Array<() => void> = []
    jest.mocked(value.api.eligibility).mockImplementation(
      () =>
        new Promise((resolve) => {
          reads.push(() => resolve({ ...eligibility }))
        }),
    )
    let send: Promise<boolean>
    if (order === 'send first') {
      send = value.session.send('overlapping send')
      await flush()
      jest.advanceTimersByTime(10_000)
    } else {
      jest.advanceTimersByTime(10_000)
      await flush()
      send = value.session.send('overlapping send')
    }
    await flush()
    // Resolve in issue order so the earlier read is the superseded one.
    while (reads.length) {
      reads.shift()!()
      await flush()
    }
    expect(await send).toBe(true)
    expect(
      value.sockets[0]!.commands.some(
        (item) => item.commandType === 'message.send',
      ),
    ).toBe(true)
    expect(value.sockets[0]!.disconnect).not.toHaveBeenCalled()
    expect(value.session.snapshot()).toMatchObject({
      phase: 'ready',
      issue: null,
    })
    value.session.stop()
  },
)
it('missing authoritative ready frame triggers bounded reconnect rather than enabling sends', async () => {
  const value = setup()
  value.session.start()
  await flush()
  jest.advanceTimersByTime(8000)
  await flush()
  expect(value.session.snapshot().phase).toBe('reconnecting')
  expect(await value.session.send('unready')).toBe(false)
  value.session.stop()
})
it('renders an authoritative tombstone only after the owner delete succeeds', async () => {
  const value = setup()
  const own = message({ senderId: user })
  jest.mocked(value.api.history).mockResolvedValue({
    items: [own],
    nextCursor: null,
    hasMore: false,
  })
  jest.mocked(value.api.remove).mockResolvedValue({
    messageId: own.messageId,
    state: 'DELETED',
    deletedAt: '2026-10-11T10:04:00Z',
    duplicate: false,
  })
  await ready(value)
  expect(await value.session.remove(own.messageId)).toBe(true)
  expect(value.session.snapshot().messages[0]).toMatchObject({
    content: null,
    state: 'DELETED',
    deletedAt: '2026-10-11T10:04:00Z',
  })
  value.session.stop()
})
it('reports a visible peer message without inferring a local moderation result', async () => {
  const value = setup()
  const peer = message({ senderId: specialist })
  jest.mocked(value.api.history).mockResolvedValue({
    items: [peer],
    nextCursor: null,
    hasMore: false,
  })
  await ready(value)
  expect(await value.session.report(peer.messageId, 'HARASSMENT')).toBe(true)
  expect(value.api.report).toHaveBeenCalledWith(
    peer.messageId,
    expect.any(String),
    'HARASSMENT',
  )
  expect(value.session.snapshot().messages[0]).toEqual(peer)
  value.session.stop()
})
it('ignores a delete response from a stopped and restarted session', async () => {
  const value = setup()
  const own = message({ senderId: user })
  jest.mocked(value.api.history).mockResolvedValue({
    items: [own],
    nextCursor: null,
    hasMore: false,
  })
  let resolveRemove:
    | ((receipt: {
        messageId: string
        state: 'DELETED'
        deletedAt: string
        duplicate: boolean
      }) => void)
    | undefined
  jest.mocked(value.api.remove).mockReturnValue(
    new Promise((resolve) => {
      resolveRemove = resolve
    }),
  )
  await ready(value)
  const pending = value.session.remove(own.messageId)
  await flush()
  value.session.stop()
  value.session.start()
  await flush()
  value.sockets[1]!.ready()
  await flush()
  resolveRemove?.({
    messageId: own.messageId,
    state: 'DELETED',
    deletedAt: '2026-10-11T10:04:00Z',
    duplicate: false,
  })
  await flush()

  expect(await pending).toBe(false)
  expect(value.session.snapshot().messages[0]).toMatchObject({
    messageId: own.messageId,
    state: 'VISIBLE',
    deletedAt: null,
  })
  value.session.stop()
})
it('ignores a report failure from a stopped and restarted session', async () => {
  const value = setup()
  const peer = message({ senderId: specialist })
  jest.mocked(value.api.history).mockResolvedValue({
    items: [peer],
    nextCursor: null,
    hasMore: false,
  })
  let rejectReport: ((error: Error) => void) | undefined
  jest.mocked(value.api.report).mockReturnValue(
    new Promise((_resolve, reject) => {
      rejectReport = reject
    }),
  )
  await ready(value)
  const pending = value.session.report(peer.messageId, 'HARASSMENT')
  await flush()
  value.session.stop()
  value.session.start()
  await flush()
  value.sockets[1]!.ready()
  await flush()
  rejectReport?.(new Error('late failure'))
  await flush()

  expect(await pending).toBe(false)
  expect(value.session.snapshot().issue).toBeNull()
  value.session.stop()
})
it('fails closed when a delete receipt names a different message', async () => {
  const value = setup()
  const own = message({ senderId: user })
  jest.mocked(value.api.history).mockResolvedValue({
    items: [own],
    nextCursor: null,
    hasMore: false,
  })
  jest.mocked(value.api.remove).mockResolvedValue({
    messageId: uuid(),
    state: 'DELETED',
    deletedAt: '2026-10-11T10:04:00Z',
    duplicate: false,
  })
  await ready(value)

  expect(await value.session.remove(own.messageId)).toBe(false)
  expect(value.session.snapshot()).toMatchObject({
    issue: 'CHAT_CONTRACT_MISMATCH',
    messages: [{ messageId: own.messageId, state: 'VISIBLE' }],
  })
  value.session.stop()
})
it('reuses moderation idempotency keys until delete and report reconciliation', async () => {
  const value = setup()
  const own = message({ senderId: user })
  const peer = message({ senderId: specialist })
  jest.mocked(value.api.history).mockResolvedValue({
    items: [own, peer],
    nextCursor: null,
    hasMore: false,
  })
  jest
    .mocked(value.api.remove)
    .mockRejectedValueOnce(new Error('lost delete response'))
    .mockResolvedValueOnce({
      messageId: own.messageId,
      state: 'DELETED',
      deletedAt: '2026-10-11T10:04:00Z',
      duplicate: true,
    })
  jest
    .mocked(value.api.report)
    .mockRejectedValueOnce(new Error('lost report response'))
    .mockResolvedValueOnce({
      reportId: uuid(),
      state: 'OPEN',
      duplicate: true,
    })
  await ready(value)

  expect(await value.session.remove(own.messageId)).toBe(false)
  expect(await value.session.remove(own.messageId)).toBe(true)
  expect(value.api.remove).toHaveBeenCalledTimes(2)
  expect(jest.mocked(value.api.remove).mock.calls[0]?.[1]).toBe(
    jest.mocked(value.api.remove).mock.calls[1]?.[1],
  )
  expect(await value.session.report(peer.messageId, 'HARASSMENT')).toBe(false)
  expect(await value.session.report(peer.messageId, 'HARASSMENT')).toBe(true)
  expect(value.api.report).toHaveBeenCalledTimes(2)
  expect(jest.mocked(value.api.report).mock.calls[0]?.[1]).toBe(
    jest.mocked(value.api.report).mock.calls[1]?.[1],
  )
  value.session.stop()
})
it.each(['USER', 'SPECIALIST'] as const)(
  'authorizes %s and subscribes before send; never fabricates receipts',
  async (role) => {
    const value = setup(role)
    await ready(value, role)
    await value.session.send('Synthetic user edit')
    const command = value.sockets[0]!.commands.find(
      (item) => item.commandType === 'message.send',
    )!
    expect(command.payload).toEqual({
      conversationId: appointmentId,
      clientMessageId: expect.any(String),
      type: 'TEXT',
      content: 'Synthetic user edit',
    })
    expect(value.api.eligibility).toHaveBeenCalledWith('SEND')
    expect(value.session.snapshot().pending[0]?.state).toBe('accepted')
    expect(value.session.snapshot().eligibility?.sessionOutcome).toBeNull()
    value.session.stop()
  },
)
it.each([
  'TOO_EARLY',
  'NOT_AVAILABLE',
  'ENDED_PROCESSING',
  'CANCELLED',
  'RESCHEDULED',
] as const)('fails closed for %s', async (phase) => {
  const value = setup()
  jest.mocked(value.api.eligibility).mockResolvedValue({
    ...eligibility,
    phase,
    subscribeAllowed: false,
    sendAllowed: false,
    checkInAllowed: false,
    historyAllowed: phase === 'ENDED_PROCESSING',
  })
  value.session.start()
  await flush()
  expect(value.factory).not.toHaveBeenCalled()
  expect(await value.session.send('must not send')).toBe(false)
  expect(value.session.snapshot().phase).toBe('blocked')
  value.session.stop()
})
it('waiting-room subscribe never grants sending or implicit check-in', async () => {
  const value = setup()
  jest
    .mocked(value.api.eligibility)
    .mockResolvedValue({ ...eligibility, phase: 'WAITING', sendAllowed: false })
  await ready(value)
  expect(await value.session.send('not started')).toBe(false)
  expect(value.sockets[0]!.commands.map((item) => item.commandType)).toEqual([
    'conversation.subscribe',
  ])
  value.session.stop()
})
it('refreshes at end boundary, never locally assigns completion', async () => {
  const value = setup()
  await ready(value)
  jest.mocked(value.api.eligibility).mockResolvedValue({
    ...eligibility,
    phase: 'ENDED_PROCESSING',
    subscribeAllowed: false,
    sendAllowed: false,
    checkInAllowed: false,
  })
  jest.advanceTimersByTime(10_000)
  await flush()
  expect(value.session.snapshot().eligibility?.phase).toBe('ENDED_PROCESSING')
  expect(value.session.snapshot().eligibility?.sessionOutcome).toBeNull()
  expect(value.sockets[0]!.disconnect).toHaveBeenCalled()
  expect(await value.session.send('closed')).toBe(false)
  value.session.stop()
})
it('reconnect gets a fresh one-use credential, reauthorizes, recovers and deduplicates/reorders history', async () => {
  const value = setup()
  await ready(value)
  const later = message({ sentAt: '2026-10-11T10:04:00Z' })
  const earlier = message()
  const event = {
    schemaVersion: 1,
    eventId: uuid(),
    correlationId: uuid(),
    occurredAt: later.sentAt,
    eventType: 'message.created',
    payload: later,
  }
  value.sockets[0]!.event('realtime.event', event)
  value.sockets[0]!.event('realtime.event', event)
  value.sockets[0]!.event('disconnect', undefined)
  expect(value.session.snapshot().phase).toBe('reconnecting')
  jest.mocked(value.api.history).mockResolvedValue({
    items: [later, earlier],
    nextCursor: null,
    hasMore: false,
  })
  jest.advanceTimersByTime(500)
  await flush()
  value.sockets[1]!.ready()
  await flush()
  expect(value.api.credential).toHaveBeenCalledTimes(2)
  expect(value.session.snapshot().messages).toEqual([earlier, later])
  expect(value.session.snapshot().phase).toBe('ready')
  value.session.stop()
})
it('lost ACK is explicit immutable retry, not a queue; accepted history reconciles it', async () => {
  const value = setup()
  await ready(value)
  value.sockets[0]!.respond = (command, callback) => {
    if (command.commandType !== 'message.send')
      callback({
        schemaVersion: 1,
        commandId: command.commandId,
        correlationId: command.correlationId,
        status: 'accepted',
        acknowledgedAt: eligibility.serverTime,
      })
  }
  const send = value.session.send('exact synthetic retry')
  await flush()
  jest.advanceTimersByTime(5000)
  await flush()
  await send
  const pending = value.session.snapshot().pending[0]!
  expect(pending.state).toBe('unconfirmed')
  expect(
    value.sockets[0]!.commands.filter(
      (item) => item.commandType === 'message.send',
    ),
  ).toHaveLength(1)
  const persisted = message({
    senderId: user,
    clientMessageId: pending.command.payload.clientMessageId!,
    content: pending.command.payload.content!,
  })
  jest
    .mocked(value.api.history)
    .mockResolvedValue({ items: [persisted], nextCursor: null, hasMore: false })
  value.sockets[0]!.respond = (command, callback) =>
    callback({
      schemaVersion: 1,
      commandId: command.commandId,
      correlationId: command.correlationId,
      status: 'duplicate',
      messageId: persisted.messageId,
      acknowledgedAt: eligibility.serverTime,
      liveDelivery: 'not_applicable',
    })
  await value.session.send(pending.command.payload.content!, pending.command)
  expect(
    value.sockets[0]!.commands.filter(
      (item) => item.commandType === 'message.send',
    ),
  ).toEqual([pending.command, pending.command])
  expect(value.session.snapshot().pending).toEqual([])
  expect(value.session.snapshot().messages).toEqual([persisted])
  value.session.stop()
})
it('background releases sockets and ignores late ACK/events; foreground recovers without replay', async () => {
  const value = setup()
  await ready(value)
  let acknowledge: ((value: unknown) => void) | undefined
  value.sockets[0]!.respond = (_command, callback) => {
    acknowledge = callback
  }
  const sent = value.session.send('background synthetic')
  await flush()
  value.session.stop()
  await flush()
  await sent
  expect(value.session.snapshot().phase).toBe('paused')
  expect(value.session.snapshot().pending[0]?.state).toBe('unconfirmed')
  acknowledge?.({})
  value.session.start()
  await flush()
  value.sockets[1]!.ready()
  await flush()
  expect(value.sockets[1]!.commands.map((item) => item.commandType)).toEqual([
    'conversation.subscribe',
  ])
  value.session.stop()
})
it.each([401, 403, 404])(
  'denies revoked/wrong actor HTTP %s and clears private display',
  async (status) => {
    const value = setup()
    await ready(value)
    jest
      .mocked(value.api.eligibility)
      .mockRejectedValue(
        new ApiError({ status, code: 'ACCESS_DENIED', message: 'synthetic' }),
      )
    await value.session.refresh()
    expect(value.session.snapshot()).toMatchObject({
      phase: 'blocked',
      eligibility: null,
      messages: [],
      pending: [],
    })
    value.session.stop()
  },
)
it('rejects foreign ready identity, wrong appointment message and conflicting duplicate', async () => {
  for (const scenario of ['actor', 'appointment', 'duplicate']) {
    const value = setup()
    value.session.start()
    await flush()
    if (scenario === 'actor') value.sockets[0]!.ready(specialist)
    else {
      value.sockets[0]!.ready()
      await flush()
      const item = message({
        conversationId: scenario === 'appointment' ? uuid() : appointmentId,
      })
      const emit = (content: string) =>
        value.sockets[0]!.event('realtime.event', {
          schemaVersion: 1,
          eventId: uuid(),
          correlationId: uuid(),
          occurredAt: item.sentAt,
          eventType: 'message.created',
          payload: { ...item, content },
        })
      emit(item.content ?? '')
      if (scenario === 'duplicate') emit('conflicting content')
    }
    await flush()
    expect(value.session.snapshot().phase).toBe('blocked')
    expect(value.session.snapshot().issue).toBe('CHAT_CONTRACT_MISMATCH')
    value.session.stop()
  }
})
it('dependency unavailable fails closed; stale credential never connects', async () => {
  const value = setup()
  jest.mocked(value.api.eligibility).mockRejectedValue(
    new ApiError({
      status: 503,
      code: 'CHAT_ELIGIBILITY_UNAVAILABLE',
      message: 'synthetic',
    }),
  )
  value.session.start()
  await flush()
  expect(value.factory).not.toHaveBeenCalled()
  value.session.stop()
  const expired = setup()
  jest.mocked(expired.api.credential).mockResolvedValue({
    accessToken: 'x'.repeat(64),
    expiresAt: '2000-01-01T00:00:00Z',
  })
  expired.session.start()
  await flush()
  expect(expired.factory).not.toHaveBeenCalled()
  expect(expired.session.snapshot().issue).toBe('AUTHENTICATION_EXPIRED')
  expired.session.stop()
})
