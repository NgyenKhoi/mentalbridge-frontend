import { act, render, waitFor } from '@testing-library/react-native'
import { AudioSession } from '@livekit/react-native'
import VoiceMedia from './VoiceMedia.native'
import { decode } from '@/parity/contracts'

const mockHandlers = new Map<string, (...args: unknown[]) => void>()
const mockMic = jest.fn(async (_enabled: boolean) => {})
const mockRoom = {
  name: '',
  state: 'connected',
  remoteParticipants: new Map(),
  localParticipant: { setMicrophoneEnabled: mockMic },
  connect: jest.fn(async () => {}),
  disconnect: jest.fn(async () => {}),
  removeAllListeners: jest.fn(),
  on: jest.fn((event: string, handler: (...args: unknown[]) => void) =>
    mockHandlers.set(event, handler),
  ),
}
jest.mock('@/video/register', () => ({}))
jest.mock('@livekit/react-native', () => ({
  AudioSession: {
    startAudioSession: jest.fn(async () => {}),
    stopAudioSession: jest.fn(async () => {}),
  },
}))
jest.mock('livekit-client', () => ({
  Room: jest.fn(() => mockRoom),
  RoomEvent: {
    ParticipantConnected: 'participant',
    TrackPublished: 'published',
    ParticipantAttributesChanged: 'attributes',
    Reconnecting: 'reconnecting',
    Reconnected: 'reconnected',
    Disconnected: 'disconnected',
  },
  ParticipantKind: { AGENT: 'agent' },
  Track: { Kind: { Audio: 'audio', Video: 'video' } },
}))
const id = '10000000-0000-4000-8000-000000000001'
const future = new Date(Date.now() + 600000).toISOString()
const connection = decode('connection', {
  voiceSessionId: id,
  transport: 'LIVEKIT_CLOUD',
  serverUrl: 'wss://voice.test',
  participantToken: 'ephemeral-test-token-in-memory',
  tokenExpiresAt: future,
  hardStopAt: future,
  audioOnly: true,
  roomName: `ai-voice-${id}`,
  agentIdentity: `va-${id}`,
})
function participant(identity: string, kind = 'agent') {
  const audio = { kind: 'audio', setSubscribed: jest.fn() },
    video = { kind: 'video', setSubscribed: jest.fn() }
  return {
    identity,
    kind,
    attributes: { 'lk.agent.state': 'speaking' },
    trackPublications: new Map([
      ['audio', audio],
      ['video', video],
    ]),
    audio,
    video,
  }
}
beforeEach(() => {
  jest.clearAllMocks()
  mockHandlers.clear()
  mockRoom.remoteParticipants.clear()
  mockRoom.name = connection.roomName
})
it('subscribes only to audio from the admitted Agent and ignores forged hints', async () => {
  const agent = participant(connection.agentIdentity),
    wrongId = participant('another-agent'),
    wrongKind = participant(connection.agentIdentity, 'standard')
  mockRoom.remoteParticipants.set('agent', agent)
  mockRoom.remoteParticipants.set('other', wrongId)
  mockRoom.remoteParticipants.set('forged', wrongKind)
  const onStatus = jest.fn(),
    onError = jest.fn()
  const view = await render(
    <VoiceMedia
      connection={connection}
      muted={false}
      onStatus={onStatus}
      onError={onError}
    />,
  )
  await waitFor(() => expect(mockMic).toHaveBeenCalledWith(true))
  expect(mockRoom.connect).toHaveBeenCalledWith(
    connection.serverUrl,
    connection.participantToken,
    { autoSubscribe: false },
  )
  expect(agent.audio.setSubscribed).toHaveBeenCalledWith(true)
  expect(agent.video.setSubscribed).toHaveBeenCalledWith(false)
  expect(wrongId.audio.setSubscribed).toHaveBeenCalledWith(false)
  expect(wrongKind.audio.setSubscribed).toHaveBeenCalledWith(false)
  onStatus.mockClear()
  await act(() => {
    mockHandlers.get('attributes')!({ 'lk.agent.state': 'speaking' }, wrongKind)
    mockHandlers.get('attributes')!({ 'lk.agent.state': 'speaking' }, wrongId)
  })
  expect(onStatus).not.toHaveBeenCalled()
  await act(() => {
    mockHandlers.get('attributes')!({ 'lk.agent.state': 'speaking' }, agent)
  })
  expect(onStatus).toHaveBeenCalledWith('Mầm đang trò chuyện')
  await view.rerender(
    <VoiceMedia
      connection={connection}
      muted
      onStatus={onStatus}
      onError={onError}
    />,
  )
  expect(mockMic).toHaveBeenLastCalledWith(false)
  await view.unmount()
  await waitFor(() => expect(AudioSession.stopAudioSession).toHaveBeenCalled())
  expect(mockRoom.disconnect).toHaveBeenCalled()
})
it('never opens the microphone after connecting to the wrong room', async () => {
  mockRoom.name = 'wrong-room'
  const onError = jest.fn()
  const view = await render(
    <VoiceMedia
      connection={connection}
      muted={false}
      onStatus={jest.fn()}
      onError={onError}
    />,
  )
  await waitFor(() => expect(onError).toHaveBeenCalled())
  expect(mockMic).not.toHaveBeenCalledWith(true)
  await view.unmount()
})
