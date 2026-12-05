import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { randomUUID } from 'expo-crypto'
import { useRef, useState } from 'react'
import { View } from 'react-native'
import { ApiError } from '@/api/api-error'
import {
  Action,
  Card,
  Field,
  Loading,
  Note,
  errorText,
  featureStyles as s,
} from '@/parity/feature-ui'
import { useOwnerClient } from '@/parity/use-owner-client'
import { createResourceApi } from '@/resources/resource-api'
import {
  createConversationSettingsApi,
  type ContextSources,
} from './conversation-settings-api'

const flags = [
  ['plan', 'Kế hoạch hỗ trợ'],
  ['diary', 'Nhật ký của tôi'],
  ['screening', 'Kết quả sàng lọc'],
] as const
export function ConversationSettings({
  subject,
  id,
  onClose,
}: {
  subject: string
  id: string
  onClose: () => void
}) {
  const client = useOwnerClient(),
    cache = useQueryClient()
  const [api] = useState(() => createConversationSettingsApi(client)),
    [resources] = useState(() => createResourceApi(client))
  const query = useQuery({
    queryKey: ['companion-settings', subject, id],
    queryFn: () => api.detail(id),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const disclosure = useQuery({
    queryKey: ['context-disclosure', subject],
    queryFn: api.disclosure,
    retry: false,
    gcTime: 0,
  })
  const consents = useQuery({
    queryKey: ['context-consents', subject],
    queryFn: api.consents,
    retry: false,
    gcTime: 0,
  })
  const [title, setTitle] = useState<string | null>(null),
    [draft, setDraft] = useState<ContextSources | null>(null),
    [showResources, setShowResources] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [uncertain, setUncertain] = useState(false)
  const running = useRef(false),
    renameIntent = useRef<{
      title: string
      version: string
      key: string
    } | null>(null),
    consentIntent = useRef<{ granted: boolean; key: string } | null>(null)
  const sources = draft ?? query.data?.context.sources
  const granted =
    consents.data?.decisions.some(
      (item) =>
        item.consentType === 'AI_CONTEXT_PROCESSING' &&
        item.policyVersion === disclosure.data?.version &&
        item.granted,
    ) ?? false
  const catalogue = useInfiniteQuery({
    queryKey: ['companion-context-resources', subject],
    initialPageParam: undefined as string | undefined,
    enabled: showResources,
    retry: false,
    gcTime: 0,
    queryFn: ({ pageParam }) =>
      resources.listResources({
        locale: 'vi-VN',
        limit: 20,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (page) => page.nextCursor,
  })
  async function reload() {
    if (running.current) return
    const fresh = await query.refetch()
    if (fresh.isSuccess) {
      setTitle(null)
      setDraft(null)
      renameIntent.current = null
      setUncertain(false)
    }
    await consents.refetch()
  }
  async function run(operation: () => Promise<unknown>, success: string) {
    if (running.current) return
    running.current = true
    setBusy(true)
    setNotice('')
    try {
      await operation()
      const fresh = await query.refetch()
      await Promise.all([
        consents.refetch(),
        cache.invalidateQueries({ queryKey: ['ai-companion', subject] }),
      ])
      if (fresh.isSuccess) {
        setTitle(null)
        setDraft(null)
      }
      setUncertain(false)
      setNotice(success)
    } catch (error) {
      setUncertain(true)
      setNotice(
        error instanceof ApiError &&
          error.code === 'AI_CONTEXT_CONSENT_REQUIRED'
          ? 'Bạn cần đồng ý xử lý bối cảnh trước khi chọn nguồn cá nhân.'
          : errorText(error),
      )
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return (
    <View style={s.stack}>
      <Action
        label="‹ Về cuộc trò chuyện"
        quiet
        disabled={busy}
        onPress={onClose}
      />
      {notice && <Note>{notice}</Note>}
      {query.isPending ? (
        <Loading />
      ) : query.isError || !query.data ? (
        <Card>
          <Note>Chưa tải được cài đặt cuộc trò chuyện.</Note>
          <Action label="Tải lại" onPress={() => void reload()} />
        </Card>
      ) : (
        <>
          <Card title="Tên cuộc trò chuyện">
            <Field
              label="Tên gợi nhớ"
              value={title ?? query.data.title}
              editable={!busy && !uncertain}
              onChangeText={setTitle}
              maxLength={160}
            />
            <Action
              label={uncertain ? 'Thử lại đổi tên' : 'Lưu tên'}
              disabled={
                busy ||
                !query.data.titleVersion ||
                !Array.from((title ?? query.data.title).trim()).length ||
                Array.from((title ?? query.data.title).trim()).length > 80
              }
              onPress={() => {
                if (!query.data?.titleVersion) return
                renameIntent.current ??= {
                  title: (title ?? query.data.title).trim(),
                  version: query.data.titleVersion,
                  key: randomUUID(),
                }
                const intent = renameIntent.current
                void run(async () => {
                  await api.rename(id, intent.version, intent.title, intent.key)
                  renameIntent.current = null
                }, 'Đã cập nhật tên cuộc trò chuyện.')
              }}
            />
            {!query.data.titleVersion && (
              <Note>Hãy tải lại để kiểm tra phiên bản tên trước khi đổi.</Note>
            )}
          </Card>
          <Card title="AI dùng bối cảnh">
            {disclosure.isPending || consents.isPending ? (
              <Loading />
            ) : disclosure.isError || consents.isError ? (
              <>
                <Note>Chưa kiểm tra được quyền dùng bối cảnh.</Note>
                <Action
                  label="Tải lại quyền bối cảnh"
                  onPress={() =>
                    void Promise.all([disclosure.refetch(), consents.refetch()])
                  }
                />
              </>
            ) : (
              <>
                <Note>{disclosure.data.content}</Note>
                <Action
                  label={
                    granted
                      ? 'Tắt quyền dùng bối cảnh'
                      : 'Tôi đồng ý dùng bối cảnh'
                  }
                  quiet
                  disabled={busy}
                  onPress={() => {
                    consentIntent.current ??= {
                      granted: !granted,
                      key: randomUUID(),
                    }
                    const intent = consentIntent.current
                    void run(async () => {
                      await api.consent(intent.granted, intent.key)
                      consentIntent.current = null
                    }, 'Đã lưu lựa chọn quyền riêng tư.')
                  }}
                />
              </>
            )}
            {sources && (
              <>
                <Note>
                  Chỉ các nguồn bạn chọn mới được yêu cầu sử dụng. Máy chủ vẫn
                  kiểm tra quyền và dữ liệu mới nhất mỗi lần.
                </Note>
                {flags.map(([field, label]) => (
                  <Action
                    key={field}
                    label={`${sources[field] ? '✓ ' : ''}${label}`}
                    quiet={!sources[field]}
                    disabled={busy || uncertain || !granted}
                    onPress={() =>
                      setDraft({ ...sources, [field]: !sources[field] })
                    }
                  />
                ))}
                <Action
                  label={`Chọn tài nguyên (${sources.resourceIds.length}/20)`}
                  quiet
                  disabled={busy || uncertain || !granted}
                  onPress={() => setShowResources(!showResources)}
                />
                {showResources && (
                  <View style={s.stack}>
                    {catalogue.isPending ? (
                      <Loading />
                    ) : catalogue.isError ? (
                      <Action
                        label="Tải lại tài nguyên"
                        onPress={() => void catalogue.refetch()}
                      />
                    ) : (
                      catalogue.data?.pages
                        .flatMap((page) => page.data)
                        .map((resource) => (
                          <Action
                            key={resource.id}
                            label={`${sources.resourceIds.includes(resource.id) ? '✓ ' : ''}${resource.title}`}
                            quiet={!sources.resourceIds.includes(resource.id)}
                            disabled={
                              busy ||
                              uncertain ||
                              !granted ||
                              (!sources.resourceIds.includes(resource.id) &&
                                sources.resourceIds.length >= 20)
                            }
                            onPress={() =>
                              setDraft({
                                ...sources,
                                resourceIds: sources.resourceIds.includes(
                                  resource.id,
                                )
                                  ? sources.resourceIds.filter(
                                      (item) => item !== resource.id,
                                    )
                                  : [...sources.resourceIds, resource.id],
                              })
                            }
                          />
                        ))
                    )}
                    {catalogue.hasNextPage && (
                      <Action
                        label="Xem thêm tài nguyên"
                        quiet
                        disabled={catalogue.isFetchingNextPage}
                        onPress={() => void catalogue.fetchNextPage()}
                      />
                    )}
                  </View>
                )}
                <Action
                  label="Lưu nguồn bối cảnh"
                  disabled={busy || uncertain || !granted || !draft}
                  onPress={() =>
                    void run(
                      () => api.context(id, sources),
                      'Đã lưu nguồn bối cảnh cho cuộc trò chuyện.',
                    )
                  }
                />
                <Action
                  label="Không dùng nguồn cá nhân"
                  quiet
                  disabled={busy}
                  onPress={() =>
                    void run(
                      () =>
                        api.context(id, {
                          plan: false,
                          diary: false,
                          screening: false,
                          resourceIds: [],
                        }),
                      'Đã bỏ chọn các nguồn cá nhân.',
                    )
                  }
                />
              </>
            )}
          </Card>
          <Action
            label="Tải lại cài đặt"
            quiet
            disabled={busy}
            onPress={() => void reload()}
          />
        </>
      )}
    </View>
  )
}
