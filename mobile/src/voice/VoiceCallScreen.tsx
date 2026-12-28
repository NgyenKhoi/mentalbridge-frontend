import { useQuery } from '@tanstack/react-query'
import { randomUUID } from 'expo-crypto'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, View } from 'react-native'
import { z } from 'zod'
import { dispatchMamGuide } from '@/mam/core/mam-guide'
import { useSession } from '@/auth/session-context'
import {
  Action,
  Card,
  FeatureScreen,
  Loading,
  Note,
  Row,
  featureStyles as s,
} from '@/parity/feature-ui'
import type { Responses } from '@/parity/contracts'
import { useOwnerClient } from '@/parity/use-owner-client'
import { createVoiceApi, voiceTerminal } from './voice-api'
import VoiceMedia from './VoiceMedia'
import { requestMicrophone } from './request-microphone'

const eligibilityCopy: Record<string, string> = {
  FREE_LOCKED: 'Gói hiện tại chưa có gọi AI. Bạn có thể xem các gói hỗ trợ.',
  CONSENT_REQUIRED: 'Bạn cần xem và đồng ý xử lý dữ liệu AI trước khi gọi.',
  VOICE_CONSENT_REQUIRED: 'Hãy đọc và xác nhận đồng ý xử lý giọng nói.',
  SESSION_LIMIT: 'Bạn đang có một phiên gọi khác.',
  GLOBAL_CAPACITY_FULL: 'Hệ thống đang bận. Bạn có thể thử lại sau.',
  QUOTA_EXHAUSTED: 'Bạn đã dùng hết thời lượng gọi hôm nay.',
  RATE_LIMITED: 'Bạn thao tác hơi nhanh. Hãy thử lại sau.',
  PROVIDER_UNAVAILABLE: 'Dịch vụ gọi AI tạm thời chưa sẵn sàng.',
  ENTITLEMENT_UNAVAILABLE: 'Chưa kiểm tra được quyền lợi gọi AI.',
  CONSENT_UNAVAILABLE: 'Chưa kiểm tra được trạng thái đồng ý của bạn.',
}
const stateCopy: Record<string, string> = {
  REQUESTED: 'Đang chuẩn bị',
  AUTHORIZED: 'Đã được cấp quyền gọi',
  CONNECTING: 'Đang kết nối',
  ACTIVE: 'Đang trò chuyện',
  RECONNECTING: 'Đang kết nối lại',
  ENDING: 'Đang xác nhận kết thúc',
  ENDED: 'Cuộc gọi đã kết thúc',
  FAILED: 'Cuộc gọi không hoàn tất',
  EXPIRED: 'Phiên gọi đã hết hạn',
}
export default function VoiceCallScreen() {
  const client = useOwnerClient(),
    { session } = useSession(),
    params = useLocalSearchParams<{ conversationId?: string }>()
  const conversation = z.uuid().safeParse(params.conversationId)
  const [api] = useState(() => createVoiceApi(client))
  const eligibility = useQuery({
    queryKey: ['voice', session?.subject, 'eligibility'],
    queryFn: api.eligibility,
    retry: false,
    gcTime: 0,
  })
  const disclosure = useQuery({
    queryKey: ['voice', session?.subject, 'disclosure'],
    queryFn: api.disclosure,
    retry: false,
    gcTime: 0,
  })
  const consent = useQuery({
    queryKey: ['voice', session?.subject, 'consent'],
    queryFn: api.consent,
    retry: false,
    gcTime: 0,
  })
  const [current, setCurrent] = useState<Responses['voiceSession'] | null>(
      null,
    ),
    [connection, setConnection] = useState<Responses['connection'] | null>(
      null,
    ),
    [muted, setMuted] = useState(false),
    [includeContext, setIncludeContext] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [mediaStatus, setMediaStatus] = useState(''),
    [now, setNow] = useState(() => Date.now())
  const running = useRef(false),
    mounted = useRef(true),
    activeSession = useRef<string | null>(null),
    endKey = useRef<string | null>(null),
    consentKey = useRef<{ key: string; granted: boolean } | null>(null),
    intent = useRef<{ key: string; body: { handoffToken?: string } } | null>(
      null,
    ),
    connectionKey = useRef<string | null>(null)
  const [uncertain, setUncertain] = useState(false)
  const connected = Boolean(connection),
    terminal = current ? voiceTerminal(current.state) : false
  // A call that really connected and then ended counts for the Mầm guide (the unwind step).
  const wasConnected = useRef(false)
  useEffect(() => {
    if (connection) wasConnected.current = true
  }, [connection])
  useEffect(() => {
    if (terminal && wasConnected.current) {
      wasConnected.current = false
      dispatchMamGuide({ type: 'call-ended' })
    }
  }, [terminal])
  const end = useCallback(async () => {
    setConnection(null)
    setMuted(true)
    const id = activeSession.current
    if (!id || running.current) return
    running.current = true
    setBusy(true)
    endKey.current ??= randomUUID()
    try {
      const latest = await api.end(id, endKey.current)
      if (mounted.current) {
        setCurrent(latest)
        setNotice(
          voiceTerminal(latest.state)
            ? 'Cuộc gọi đã kết thúc.'
            : 'Đã tắt âm thanh; đang xác nhận kết thúc.',
        )
      }
      if (voiceTerminal(latest.state)) activeSession.current = null
    } catch {
      if (mounted.current)
        setNotice(
          'Âm thanh đã tắt. Chưa xác nhận được việc kết thúc. Hãy thử lại hoặc kiểm tra trạng thái.',
        )
    } finally {
      running.current = false
      if (mounted.current) setBusy(false)
    }
  }, [api])
  useEffect(() => {
    mounted.current = true
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void end()
    })
    return () => {
      mounted.current = false
      sub.remove()
      const id = activeSession.current
      if (id) {
        endKey.current ??= randomUUID()
        void api.end(id, endKey.current).catch(() => undefined)
      }
    }
  }, [api, end])
  const sessionId = current?.voiceSessionId
  const hardStopAt = current?.hardStopAt ?? connection?.hardStopAt
  const refreshEligibility = eligibility.refetch
  useEffect(() => {
    if (!sessionId || terminal) return
    let active = true,
      fetching = false
    const timer = setInterval(() => {
      setNow(Date.now())
      if (hardStopAt && Date.now() >= Date.parse(hardStopAt)) {
        setConnection(null)
        void end()
      }
      if (fetching) return
      fetching = true
      void api
        .session(sessionId)
        .then((result) => {
          if (!active) return
          setCurrent(result)
          if (voiceTerminal(result.state)) {
            setConnection(null)
            activeSession.current = null
            void refreshEligibility()
          }
        })
        .catch(() => {
          if (active)
            setNotice(
              'Chưa cập nhật được trạng thái cuộc gọi. Bạn vẫn có thể tắt micro và kết thúc.',
            )
        })
        .finally(() => {
          fetching = false
        })
    }, 3000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [api, sessionId, hardStopAt, terminal, end, refreshEligibility])
  async function grant(granted: boolean) {
    if (running.current || !disclosure.data) return
    // Reuse the key only to replay the same decision; a different decision is a new command.
    if (consentKey.current?.granted !== granted)
      consentKey.current = { key: randomUUID(), granted }
    running.current = true
    setBusy(true)
    try {
      await api.saveConsent(
        {
          consentVersion: disclosure.data.consentVersion,
          granted: consentKey.current.granted,
        },
        consentKey.current.key,
      )
      consentKey.current = null
      await Promise.all([eligibility.refetch(), consent.refetch()])
      setNotice(
        granted
          ? 'Đã lưu lựa chọn của bạn. Bạn có thể bắt đầu cuộc gọi.'
          : 'Đã tắt quyền xử lý giọng nói.',
      )
    } catch {
      setNotice(
        'Chưa lưu được lựa chọn. Hãy kiểm tra lại trước khi bắt đầu gọi.',
      )
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  async function connect(id: string) {
    connectionKey.current ??= randomUUID()
    const admitted = await api.connection(id, connectionKey.current)
    if (!mounted.current || AppState.currentState !== 'active') return
    setConnection(admitted)
    setMuted(false)
    connectionKey.current = null
  }
  async function start() {
    if (running.current) return
    running.current = true
    setBusy(true)
    setNotice('')
    try {
      const fresh = await api.eligibility()
      if (!intent.current && !fresh.eligible) {
        setNotice(eligibilityCopy[fresh.state] ?? 'Chưa thể bắt đầu gọi.')
        await eligibility.refetch()
        return
      }
      if (!(await requestMicrophone())) {
        setNotice(
          'Cần quyền micro để gọi. Bạn có thể bật quyền trong cài đặt điện thoại.',
        )
        return
      }
      if (!mounted.current || AppState.currentState !== 'active') return
      if (!intent.current) {
        let body: { handoffToken?: string } = {}
        if (includeContext && conversation.success) {
          if (!fresh.textContextHandoffEnabled)
            throw new Error('CONTEXT_DISABLED')
          const handoff = await api.handoff(conversation.data)
          if (Date.parse(handoff.expiresAt) <= Date.now())
            throw new Error('HANDOFF_EXPIRED')
          body = { handoffToken: handoff.handoffToken }
        }
        intent.current = { key: randomUUID(), body }
      }
      const created = await api.start(intent.current.key, intent.current.body)
      activeSession.current = created.voiceSessionId
      setCurrent(created)
      intent.current = null
      setUncertain(false)
      if (!mounted.current || AppState.currentState !== 'active') {
        endKey.current ??= randomUUID()
        await api.end(created.voiceSessionId, endKey.current)
        activeSession.current = null
        return
      }
      if (!voiceTerminal(created.state)) await connect(created.voiceSessionId)
    } catch {
      setUncertain(Boolean(intent.current))
      setConnection(null)
      setNotice(
        'Chưa kết nối được cuộc gọi. Kiểm tra trạng thái trước khi thử lại; yêu cầu chưa rõ kết quả sẽ được thử lại cùng mã để tránh tạo phiên trùng.',
      )
    } finally {
      running.current = false
      if (mounted.current) setBusy(false)
    }
  }
  const mediaError = useCallback(() => {
    setConnection(null)
    setNotice(
      'Âm thanh bị ngắt. Bạn có thể kiểm tra phiên và kết nối lại, hoặc kết thúc cuộc gọi.',
    )
  }, [])
  async function reconnect() {
    if (!current || terminal || running.current) return
    running.current = true
    setBusy(true)
    try {
      const latest = await api.session(current.voiceSessionId)
      setCurrent(latest)
      if (
        !voiceTerminal(latest.state) &&
        (!latest.hardStopAt || Date.parse(latest.hardStopAt) > Date.now())
      )
        await connect(latest.voiceSessionId)
    } catch {
      mediaError()
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  const seconds = hardStopAt
    ? Math.max(0, Math.ceil((Date.parse(hardStopAt) - now) / 1000))
    : 0
  return (
    <FeatureScreen
      title="Gọi cho Mầm"
      description="Một cuộc trò chuyện bằng giọng nói với AI, không thay thế hỗ trợ chuyên môn."
    >
      {notice && <Note>{notice}</Note>}
      {eligibility.isPending ? (
        <Loading />
      ) : eligibility.isError ? (
        <Card>
          <Note>Chưa kiểm tra được quyền gọi.</Note>
          <Action label="Thử lại" onPress={() => void eligibility.refetch()} />
        </Card>
      ) : (
        <Card
          title={
            eligibility.data.eligible
              ? 'Bạn có thể bắt đầu'
              : 'Quyền gọi của bạn'
          }
        >
          <Note>
            {eligibilityCopy[eligibility.data.state] ??
              `Có thể gọi tối đa ${Math.floor(eligibility.data.availableSessionSeconds / 60)} phút cho phiên này.`}
          </Note>
          {eligibility.data.state === 'FREE_LOCKED' && (
            <Action
              label="Xem gói dịch vụ"
              onPress={() => router.push('/(user)/subscription')}
            />
          )}
          {eligibility.data.state === 'CONSENT_REQUIRED' && (
            <Action
              label="Xem đồng ý xử lý AI"
              onPress={() => router.push('/(user)/ai-companion')}
            />
          )}
          <Action
            label="Kiểm tra lại quyền gọi"
            quiet
            disabled={busy}
            onPress={() =>
              void Promise.all([eligibility.refetch(), consent.refetch()])
            }
          />
        </Card>
      )}
      {!connected && !current && (
        <Card title="Quyền xử lý giọng nói">
          {disclosure.isPending || consent.isPending ? (
            <Loading />
          ) : disclosure.isError || consent.isError ? (
            <>
              <Note>Chưa tải được nội dung đồng ý.</Note>
              <Action
                label="Tải lại nội dung"
                quiet
                onPress={() =>
                  void Promise.all([disclosure.refetch(), consent.refetch()])
                }
              />
            </>
          ) : (
            <>
              <Note>{disclosure.data.disclosureText}</Note>
              <Note>
                {consent.data.current && consent.data.granted
                  ? 'Bạn đã đồng ý với nội dung hiện hành.'
                  : 'Hãy đọc nội dung trước khi đồng ý.'}
              </Note>
              <Action
                label={
                  consent.data.current && consent.data.granted
                    ? 'Tắt quyền xử lý giọng nói'
                    : 'Tôi đồng ý xử lý giọng nói'
                }
                quiet
                disabled={busy}
                onPress={() =>
                  void grant(!(consent.data.current && consent.data.granted))
                }
              />
            </>
          )}
        </Card>
      )}
      {!current &&
        conversation.success &&
        eligibility.data?.textContextHandoffEnabled && (
          <Card title="Ngữ cảnh cuộc trò chuyện">
            <Note>
              Bạn có thể cho phép dùng tối đa hai cặp tin nhắn gần đây của cuộc
              trò chuyện đã chọn cho cuộc gọi này.
            </Note>
            <Action
              label={
                includeContext
                  ? '✓ Dùng cuộc trò chuyện đã chọn'
                  : 'Không dùng cuộc trò chuyện trước'
              }
              quiet
              disabled={busy || uncertain}
              onPress={() => setIncludeContext(!includeContext)}
            />
          </Card>
        )}
      {!current && (
        <Action
          label={
            busy
              ? 'Đang chuẩn bị…'
              : uncertain
                ? 'Thử lại yêu cầu gọi'
                : 'Bắt đầu cuộc gọi'
          }
          disabled={busy || (!eligibility.data?.eligible && !uncertain)}
          onPress={() => void start()}
        />
      )}
      {current && (
        <Card title={stateCopy[current.state] ?? 'Trạng thái cuộc gọi'}>
          <Note>{mediaStatus}</Note>
          {!terminal && (
            <Row
              label="Thời lượng còn lại"
              value={`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}
            />
          )}
          <View style={s.group}>
            {connected && (
              <Action
                label={muted ? 'Bật micro' : 'Tắt micro'}
                quiet
                onPress={() => setMuted(!muted)}
              />
            )}
            {!terminal && !connected && (
              <Action
                label="Kiểm tra và kết nối lại"
                quiet
                disabled={busy || seconds === 0}
                onPress={() => void reconnect()}
              />
            )}
            {!terminal && (
              <Action
                label="Kết thúc cuộc gọi"
                danger
                disabled={busy}
                onPress={() => void end()}
              />
            )}
          </View>
          {terminal && (
            <Action
              label="Về trò chuyện văn bản"
              onPress={() => router.back()}
            />
          )}
        </Card>
      )}
      {connection && (
        <VoiceMedia
          connection={connection}
          muted={muted}
          onStatus={setMediaStatus}
          onError={mediaError}
        />
      )}
    </FeatureScreen>
  )
}
