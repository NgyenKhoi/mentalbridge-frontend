import {
  decode,
  VoiceError,
  type Responses,
  type ConsentCommand,
  type VoiceStartCommand,
} from './contract'

async function read<K extends keyof Responses>(
  path: string,
  kind: K,
  signal?: AbortSignal,
  command?: { key?: string; body: object; keepalive?: boolean },
): Promise<Responses[K]> {
  let response: Response
  try {
    response = await fetch(`/api/ai-companion/voice/${path}`, {
      method: command ? 'POST' : 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      keepalive: command?.keepalive ?? false,
      signal: AbortSignal.any([
        ...(signal ? [signal] : []),
        AbortSignal.timeout(12_000),
      ]),
      ...(command
        ? {
            headers: {
              'Content-Type': 'application/json',
              ...(command.key ? { 'Idempotency-Key': command.key } : {}),
            },
            body: JSON.stringify(command.body),
          }
        : {}),
    })
  } catch {
    throw new VoiceError(command ? 'OUTCOME_UNKNOWN' : 'VOICE_UNAVAILABLE')
  }
  let value: unknown
  try {
    value = await response.json()
  } catch {
    // A gateway's own error page on a read is an outage, not a broken contract.
    throw new VoiceError(
      !command && response.status >= 500
        ? 'VOICE_UNAVAILABLE'
        : 'INVALID_RESPONSE',
      response.status,
    )
  }
  if (!response.ok)
    throw new VoiceError(
      typeof value === 'object' &&
        value !== null &&
        'code' in value &&
        typeof value.code === 'string'
        ? value.code
        : 'VOICE_UNAVAILABLE',
      response.status,
    )
  return decode(kind, value)
}
export const voiceClient = {
  eligibility: (signal?: AbortSignal) =>
    read('eligibility', 'eligibility', signal),
  disclosure: (signal?: AbortSignal) =>
    read('disclosure', 'disclosure', signal),
  consent: (body: ConsentCommand, key: string, signal?: AbortSignal) =>
    read('consent', 'consent', signal, { key, body }),
  contextHandoff: (conversationId: string, signal?: AbortSignal) =>
    read('context-handoffs', 'handoff', signal, {
      body: { conversationId },
    }),
  create: (key: string, body: VoiceStartCommand = {}, signal?: AbortSignal) =>
    read('sessions', 'session', signal, { key, body }),
  session: (id: string, signal?: AbortSignal) =>
    read(`sessions/${id}`, 'session', signal),
  connection: (id: string, key: string, signal?: AbortSignal) =>
    read(`sessions/${id}/connection`, 'connection', signal, { key, body: {} }),
  end: (id: string, key: string, signal?: AbortSignal, keepalive = false) =>
    read(`sessions/${id}/end`, 'session', signal, { key, body: {}, keepalive }),
}
