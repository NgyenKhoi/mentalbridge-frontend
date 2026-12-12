'use client'

import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useFeedback } from './ui/FeedbackProvider'
import {
  adminResourcesApi,
  type ResourceDetail,
  type ResourceSummary,
  type ResourceCategory,
  type UpdateResourceRequest,
} from '../lib/api/admin-resources'
import { toApiError } from '../lib/api/api-error'

import './admin-content-manager.css'

type ContentItem = ResourceSummary & {
  icon: string
  meta: string
}

const categoryIcons: Record<ResourceCategory, string> = {
  BREATHING: '◌',
  MEDITATION: '◯',
  ARTICLE: '▣',
  VIDEO: '▷',
  JOURNALING: '✎',
  COMMUNITY: '◈',
}

const categoryLabels: Record<ResourceCategory, string> = {
  BREATHING: 'Thở',
  MEDITATION: 'Thiền',
  ARTICLE: 'Bài viết',
  VIDEO: 'Video',
  JOURNALING: 'Nhật ký',
  COMMUNITY: 'Cộng đồng',
}

const statusLabels: Record<string, string> = {
  DRAFT: 'Bản nháp',
  PUBLISHED: 'Đã xuất bản',
  ARCHIVED: 'Đã lưu trữ',
}

function formatDate(dateString: string | null): string {
  if (!dateString) return ''
  const date = new Date(dateString)
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

function toDateTimeInput(value: string | null | undefined) {
  if (!value) return ''

  const instant = new Date(value)
  if (!Number.isFinite(instant.getTime())) return ''

  const pad = (part: number) => String(part).padStart(2, '0')
  return `${instant.getFullYear()}-${pad(instant.getMonth() + 1)}-${pad(
    instant.getDate(),
  )}T${pad(instant.getHours())}:${pad(instant.getMinutes())}`
}

function toIsoOrNull(
  value: string,
  originalValue?: string | null,
): string | null {
  if (originalValue && value === toDateTimeInput(originalValue)) {
    return originalValue
  }
  return value ? new Date(value).toISOString() : null
}

function mutationMessage(error: unknown, fallback: string) {
  const apiError = toApiError(error)
  if (apiError.code === 'INVALID_STATE_TRANSITION') {
    return 'Tài nguyên đã thay đổi. Dữ liệu mới nhất đang được tải lại.'
  }
  if (apiError.code === 'CONTENT_COMMAND_OUTCOME_UNKNOWN') {
    return 'Chưa xác nhận được kết quả thao tác. Hãy tải lại trước khi thử tiếp.'
  }
  if (apiError.status === 403)
    return 'Phiên hiện tại không có quyền quản trị tài nguyên.'
  if (apiError.code === 'CONTENT_TIMEOUT')
    return 'Dịch vụ nội dung phản hồi quá chậm.'
  return fallback
}

function ResourceEditor({
  resource,
  detail,
  onArchive,
  onCreateVersion,
  onDelete,
  onPublish,
  onReview,
  onUpdate,
  archivePending,
  createVersionPending,
  deletePending,
  publishPending,
  reviewPending,
  updatePending,
}: {
  resource: ContentItem
  detail: ResourceDetail
  onArchive: () => void
  onCreateVersion: () => void
  onDelete: () => void
  onPublish: () => void
  onReview: (decision: 'APPROVED' | 'REJECTED') => void
  onUpdate: (data: UpdateResourceRequest) => void
  archivePending: boolean
  createVersionPending: boolean
  deletePending: boolean
  publishPending: boolean
  reviewPending: boolean
  updatePending: boolean
}) {
  const [editTitle, setEditTitle] = useState(detail.title)
  const [editSummary, setEditSummary] = useState(detail.summary)
  const [editLocale, setEditLocale] = useState(detail.locale)
  const [editBody, setEditBody] = useState(detail.contentBody ?? '')
  const [editUrl, setEditUrl] = useState(detail.externalUrl ?? '')
  const [editSourceOrganization, setEditSourceOrganization] = useState(
    detail.sourceOrganization ?? '',
  )
  const [editSourceTitle, setEditSourceTitle] = useState(
    detail.sourceTitle ?? '',
  )
  const [editSourceUrl, setEditSourceUrl] = useState(detail.sourceUrl ?? '')
  const [editSourceReviewNote, setEditSourceReviewNote] = useState(
    detail.sourceReviewNote ?? '',
  )
  const [editSourceRetrievedAt, setEditSourceRetrievedAt] = useState(
    toDateTimeInput(detail.sourceRetrievedAt),
  )
  const [editSourceContentHash, setEditSourceContentHash] = useState(
    detail.sourceContentHash ?? '',
  )
  const [editEffectiveAt, setEditEffectiveAt] = useState(
    toDateTimeInput(detail.effectiveAt),
  )
  const [editExpiresAt, setEditExpiresAt] = useState(
    toDateTimeInput(detail.expiresAt),
  )

  const hasEdits =
    editTitle !== detail.title ||
    editSummary !== detail.summary ||
    editLocale !== detail.locale ||
    editBody !== (detail.contentBody ?? '') ||
    editUrl !== (detail.externalUrl ?? '') ||
    editSourceOrganization !== (detail.sourceOrganization ?? '') ||
    editSourceTitle !== (detail.sourceTitle ?? '') ||
    editSourceUrl !== (detail.sourceUrl ?? '') ||
    editSourceReviewNote !== (detail.sourceReviewNote ?? '') ||
    editSourceRetrievedAt !== toDateTimeInput(detail.sourceRetrievedAt) ||
    editSourceContentHash !== (detail.sourceContentHash ?? '') ||
    editEffectiveAt !== toDateTimeInput(detail.effectiveAt) ||
    editExpiresAt !== toDateTimeInput(detail.expiresAt)
  const hasCompleteSource =
    Boolean(editSourceOrganization.trim()) &&
    Boolean(editSourceTitle.trim()) &&
    Boolean(editSourceUrl.trim()) &&
    Boolean(editSourceReviewNote.trim()) &&
    Boolean(editSourceRetrievedAt) &&
    /^[a-f0-9]{64}$/.test(editSourceContentHash)
  const reviewDecision = detail.reviewDecision?.decision ?? null
  const reviewStatus =
    reviewDecision === 'APPROVED'
      ? {
          icon: '✓',
          title: 'Đã phê duyệt',
          description: `Rà soát lúc ${formatDate(detail.reviewDecision?.reviewedAt ?? null)}`,
        }
      : reviewDecision === 'REJECTED'
        ? {
            icon: '!',
            title: 'Đã từ chối',
            description:
              'Cần chỉnh sửa và lưu thành phiên bản mới trước khi rà soát lại.',
          }
        : {
            icon: '○',
            title: 'Chưa có quyết định rà soát',
            description: 'Cần người có thẩm quyền rà soát phiên bản này.',
          }

  return (
    <article className="acm-editor">
      <header>
        <div>
          <span>CHI TIẾT TÀI NGUYÊN</span>
          <h2>{resource.title}</h2>
          <p>
            {resource.id.slice(-8).toUpperCase()} · Cập nhật gần nhất{' '}
            {formatDate(resource.updatedAt ?? null)}
          </p>
        </div>
        <label className="acm-visibility">
          <span>
            <strong>
              {detail.status === 'PUBLISHED'
                ? 'Đang hiển thị'
                : statusLabels[detail.status]}
            </strong>
            <small>
              {detail.status === 'PUBLISHED'
                ? 'Người dùng có thể truy cập'
                : 'Không hiển thị với người dùng'}
            </small>
          </span>
        </label>
      </header>

      <div className="acm-editor-summary">
        <span>
          <small>Trạng thái</small>
          <strong>{statusLabels[detail.status]}</strong>
        </span>
        <span>
          <small>Danh mục &amp; Ngôn ngữ</small>
          <strong>{resource.meta}</strong>
        </span>
        <span>
          <small>Phiên bản</small>
          <strong>v{detail.version}</strong>
        </span>
      </div>

      <section className="acm-form">
        <header>
          <span>01</span>
          <div>
            <h3>Thông tin hiển thị</h3>
            <p>Nội dung người dùng nhìn thấy trên MentalBridge.</p>
          </div>
        </header>
        <div className="acm-form-grid">
          <label>
            <span>Tiêu đề</span>
            <input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              disabled={detail.status !== 'DRAFT'}
            />
          </label>
          <label>
            <span>Ngôn ngữ (BCP 47)</span>
            <input
              value={editLocale}
              onChange={(event) => setEditLocale(event.target.value)}
              disabled={detail.status !== 'DRAFT'}
            />
          </label>
          <label className="wide">
            <span>Mô tả ngắn</span>
            <textarea
              value={editSummary}
              onChange={(e) => setEditSummary(e.target.value)}
              rows={3}
              disabled={detail.status !== 'DRAFT'}
            />
          </label>
        </div>
        <div className="acm-form-grid">
          <label className="wide">
            <span>Nội dung chi tiết</span>
            <textarea
              value={editBody}
              onChange={(event) => setEditBody(event.target.value)}
              rows={6}
              disabled={detail.status !== 'DRAFT'}
            />
          </label>
          <label className="wide">
            <span>Liên kết HTTP(S)</span>
            <input
              type="url"
              value={editUrl}
              onChange={(event) => setEditUrl(event.target.value)}
              disabled={detail.status !== 'DRAFT'}
            />
          </label>
          <label>
            <span>Hiệu lực từ</span>
            <input
              type="datetime-local"
              value={editEffectiveAt}
              onChange={(event) => setEditEffectiveAt(event.target.value)}
              disabled={detail.status !== 'DRAFT'}
            />
          </label>
          <label>
            <span>Hết hiệu lực</span>
            <input
              type="datetime-local"
              value={editExpiresAt}
              onChange={(event) => setEditExpiresAt(event.target.value)}
              disabled={detail.status !== 'DRAFT'}
            />
          </label>
        </div>
        {reviewDecision !== 'APPROVED' && !hasCompleteSource && (
          <p>
            Điền đầy đủ thông tin nguồn và lưu thay đổi trước khi phê duyệt.
          </p>
        )}
      </section>

      <section className="acm-form">
        <header>
          <span>02</span>
          <div>
            <h3>Thông tin nguồn</h3>
            <p>Ghi lại nguồn dùng để kiểm tra nội dung trước khi xuất bản.</p>
          </div>
        </header>
        <div className="acm-form-grid">
          <label>
            <span>Tổ chức nguồn</span>
            <input
              value={editSourceOrganization}
              onChange={(event) =>
                setEditSourceOrganization(event.target.value)
              }
              disabled={detail.status !== 'DRAFT'}
            />
          </label>
          <label>
            <span>Tên tài liệu nguồn</span>
            <input
              value={editSourceTitle}
              onChange={(event) => setEditSourceTitle(event.target.value)}
              disabled={detail.status !== 'DRAFT'}
            />
          </label>
          <label className="wide">
            <span>Liên kết nguồn</span>
            <input
              type="url"
              value={editSourceUrl}
              onChange={(event) => setEditSourceUrl(event.target.value)}
              disabled={detail.status !== 'DRAFT'}
            />
          </label>
          <label className="wide">
            <span>Ghi chú rà soát</span>
            <textarea
              value={editSourceReviewNote}
              onChange={(event) => setEditSourceReviewNote(event.target.value)}
              rows={3}
              disabled={detail.status !== 'DRAFT'}
            />
          </label>
          <label>
            <span>Ngày lấy nguồn</span>
            <input
              type="datetime-local"
              value={editSourceRetrievedAt}
              onChange={(event) => setEditSourceRetrievedAt(event.target.value)}
              disabled={detail.status !== 'DRAFT'}
            />
          </label>
          <label>
            <span>Mã kiểm tra SHA-256</span>
            <input
              value={editSourceContentHash}
              onChange={(event) => setEditSourceContentHash(event.target.value)}
              disabled={detail.status !== 'DRAFT'}
              pattern="[a-f0-9]{64}"
            />
          </label>
        </div>
      </section>

      <section className="acm-safety">
        <header>
          <span>03</span>
          <div>
            <h3>Kiểm tra an toàn</h3>
            <p>Đảm bảo thông tin phù hợp trước khi công khai.</p>
          </div>
        </header>
        <div>
          <p>
            <i>{reviewStatus.icon}</i>
            <span>
              <strong>{reviewStatus.title}</strong>
              <small>{reviewStatus.description}</small>
            </span>
          </p>
        </div>
      </section>

      <aside className="acm-note">
        <i aria-hidden="true">i</i>
        <p>
          <strong>Nội dung tự chăm sóc không thay thế điều trị.</strong>
          <span>
            Mọi hướng dẫn cần dùng ngôn ngữ an toàn và tránh đưa ra kết luận lâm
            sàng.
          </span>
        </p>
      </aside>

      <footer>
        {detail.status === 'DRAFT' && (
          <>
            {detail.isCorrectionDraft ? (
              <p role="status">
                Bản chỉnh sửa này được giữ lại để bảo toàn lịch sử đã xuất bản.
              </p>
            ) : (
              <button onClick={onDelete} disabled={deletePending}>
                Xóa bản nháp
              </button>
            )}
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {hasEdits && (
                <button
                  onClick={() =>
                    onUpdate({
                      title: editTitle,
                      summary: editSummary,
                      locale: editLocale,
                      contentBody: editBody || null,
                      externalUrl: editUrl || null,
                      sourceOrganization: editSourceOrganization || null,
                      sourceTitle: editSourceTitle || null,
                      sourceUrl: editSourceUrl || null,
                      sourceReviewNote: editSourceReviewNote || null,
                      sourceRetrievedAt: toIsoOrNull(
                        editSourceRetrievedAt,
                        detail.sourceRetrievedAt,
                      ),
                      sourceContentHash: editSourceContentHash || null,
                      effectiveAt: toIsoOrNull(
                        editEffectiveAt,
                        detail.effectiveAt,
                      ),
                      expiresAt: toIsoOrNull(editExpiresAt, detail.expiresAt),
                    })
                  }
                  disabled={updatePending || (!editBody && !editUrl)}
                >
                  {updatePending ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              )}
              {reviewDecision === null && (
                <>
                  <button
                    onClick={() => onReview('REJECTED')}
                    disabled={hasEdits || reviewPending}
                  >
                    {reviewPending ? 'Đang ghi nhận...' : 'Từ chối phiên bản'}
                  </button>
                  <button
                    className="acm-save"
                    onClick={() => onReview('APPROVED')}
                    disabled={hasEdits || reviewPending || !hasCompleteSource}
                  >
                    {reviewPending ? 'Đang ghi nhận...' : 'Phê duyệt phiên bản'}
                  </button>
                </>
              )}
              {reviewDecision === 'APPROVED' && (
                <button
                  className="acm-save"
                  onClick={onPublish}
                  disabled={hasEdits || publishPending}
                >
                  {publishPending
                    ? 'Đang xuất bản...'
                    : 'Xuất bản phiên bản này'}
                </button>
              )}
            </div>
          </>
        )}
        {detail.status === 'PUBLISHED' && (
          <button onClick={onArchive} disabled={archivePending}>
            Lưu trữ
          </button>
        )}
        {detail.status === 'ARCHIVED' && (
          <button onClick={onCreateVersion} disabled={createVersionPending}>
            {createVersionPending ? 'Đang tạo...' : 'Tạo bản chỉnh sửa mới'}
          </button>
        )}
      </footer>
    </article>
  )
}

export default function AdminContentManager({
  onNotice,
}: {
  onNotice: (message: string) => void
}) {
  const { confirm: confirmAction, showActionToast } = useFeedback()
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [reconcilingId, setReconcilingId] = useState<string | null>(null)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const createAttempt = useRef<{ fingerprint: string; key: string } | null>(
    null,
  )
  const addButton = useRef<HTMLButtonElement>(null)
  const createDialog = useRef<HTMLDivElement>(null)

  const {
    data: resourcesData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['admin', 'resources'],
    queryFn: () => adminResourcesApi.listAll(),
  })

  const resources: ContentItem[] = useMemo(() => {
    if (!resourcesData?.data) return []
    return resourcesData.data.map((r) => ({
      ...r,
      icon: categoryIcons[r.category] || '?',
      meta: `${categoryLabels[r.category]} · ${r.locale}`,
    }))
  }, [resourcesData])

  const filtered = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase('vi')
    return keyword
      ? resources.filter((item) =>
          `${item.title} ${item.meta} ${statusLabels[item.status]}`
            .toLocaleLowerCase('vi')
            .includes(keyword),
        )
      : resources
  }, [query, resources])

  // Auto-select first resource nếu chưa có selection
  const activeId = selectedId || resources[0]?.id || null

  const selectedResource = useMemo(
    () => resources.find((item) => item.id === activeId),
    [resources, activeId],
  )

  const {
    data: detailData,
    isLoading: detailLoading,
    error: detailError,
  } = useQuery({
    queryKey: ['admin', 'resources', activeId],
    queryFn: () => adminResourcesApi.getById(activeId!),
    enabled: !!activeId,
  })

  const archiveMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      adminResourcesApi.archive(id, version),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] })
      queryClient.invalidateQueries({
        queryKey: ['admin', 'resources', activeId],
      })
      onNotice('Đã lưu trữ tài nguyên thành công')
      showActionToast({ title: 'Đã lưu trữ tài nguyên', tone: 'success' })
    },
    onError: (mutationError) => {
      onNotice(mutationMessage(mutationError, 'Không thể lưu trữ tài nguyên'))
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] })
      queryClient.invalidateQueries({
        queryKey: ['admin', 'resources', activeId],
      })
    },
  })

  const reviewMutation = useMutation({
    mutationFn: ({
      id,
      version,
      decision,
    }: {
      id: string
      version: number
      decision: 'APPROVED' | 'REJECTED'
    }) =>
      adminResourcesApi.review(
        id,
        version,
        decision,
        decision === 'APPROVED'
          ? 'SOURCE_AND_CONTENT_APPROVED'
          : 'SOURCE_REQUIRES_REVISION',
      ),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] })
      queryClient.invalidateQueries({
        queryKey: ['admin', 'resources', activeId],
      })
      onNotice(
        variables.decision === 'APPROVED'
          ? 'Đã phê duyệt phiên bản tài nguyên'
          : 'Đã từ chối phiên bản tài nguyên',
      )
      showActionToast({
        title: 'Đã ghi nhận quyết định rà soát',
        tone: 'success',
      })
    },
    onError: (mutationError, variables) => {
      onNotice(
        mutationMessage(
          mutationError,
          variables.decision === 'APPROVED'
            ? 'Không thể phê duyệt. Hãy kiểm tra đầy đủ thông tin nguồn và quyền rà soát.'
            : 'Không thể ghi nhận từ chối. Hãy tải lại và kiểm tra quyền rà soát.',
        ),
      )
    },
  })

  const publishMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      adminResourcesApi.publish(id, version),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] })
      queryClient.invalidateQueries({
        queryKey: ['admin', 'resources', activeId],
      })
      onNotice('Đã xuất bản phiên bản tài nguyên')
      showActionToast({ title: 'Đã xuất bản tài nguyên', tone: 'success' })
    },
    onError: (mutationError) => {
      onNotice(
        mutationMessage(
          mutationError,
          'Không thể xuất bản. Hãy tải lại và kiểm tra quyết định rà soát.',
        ),
      )
    },
  })

  const createVersionMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      adminResourcesApi.createVersion(id, version),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] })
      queryClient.invalidateQueries({
        queryKey: ['admin', 'resources', activeId],
      })
      onNotice('Đã tạo bản nháp chỉnh sửa mới')
      showActionToast({ title: 'Đã tạo phiên bản mới', tone: 'success' })
    },
    onError: (mutationError) => {
      onNotice(
        mutationMessage(mutationError, 'Không thể tạo bản chỉnh sửa mới'),
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      adminResourcesApi.delete(id, version),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] })
      setSelectedId(null)
      onNotice('Đã xóa tài nguyên thành công')
      showActionToast({ title: 'Đã xóa tài nguyên', tone: 'success' })
    },
    onError: (mutationError) => {
      onNotice(mutationMessage(mutationError, 'Không thể xóa tài nguyên'))
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] })
      queryClient.invalidateQueries({
        queryKey: ['admin', 'resources', activeId],
      })
    },
  })

  const createMutation = useMutation({
    mutationFn: ({
      data,
      idempotencyKey,
    }: {
      data: Parameters<typeof adminResourcesApi.create>[0]
      idempotencyKey: string
    }) => adminResourcesApi.create(data, idempotencyKey),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] })
      setShowCreateForm(false)
      createAttempt.current = null
      setSelectedId(data.id)
      onNotice('Đã tạo tài nguyên mới thành công')
      showActionToast({ title: 'Đã tạo bản nháp tài nguyên', tone: 'success' })
    },
    onError: (mutationError) =>
      onNotice(mutationMessage(mutationError, 'Không thể tạo tài nguyên mới')),
  })

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      version,
      data,
    }: {
      id: string
      version: number
      data: UpdateResourceRequest
    }) => adminResourcesApi.update(id, version, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] })
      queryClient.invalidateQueries({
        queryKey: ['admin', 'resources', activeId],
      })
      onNotice('Đã cập nhật tài nguyên thành công')
      showActionToast({ title: 'Đã cập nhật tài nguyên', tone: 'success' })
    },
    onError: async (mutationError, variables) => {
      onNotice(mutationMessage(mutationError, 'Không thể cập nhật tài nguyên'))
      const isConflict = toApiError(mutationError).status === 409
      if (isConflict) setReconcilingId(variables.id)

      try {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] }),
          queryClient.invalidateQueries({
            queryKey: ['admin', 'resources', variables.id],
          }),
        ])
      } finally {
        if (isConflict) {
          setReconcilingId((current) =>
            current === variables.id ? null : current,
          )
        }
      }
    },
  })

  const handleCreateSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const category = formData.get('category') as ResourceCategory
    const title = formData.get('title') as string
    const summary = formData.get('summary') as string
    const contentBody = formData.get('contentBody') as string
    const externalUrl = formData.get('externalUrl') as string
    const locale = formData.get('locale') as string
    const effectiveAt = formData.get('effectiveAt') as string
    const expiresAt = formData.get('expiresAt') as string

    if (!category || !title || !summary) {
      onNotice('Vui lòng điền đầy đủ thông tin bắt buộc')
      return
    }

    if (!contentBody && !externalUrl) {
      onNotice('Cần nhập nội dung chi tiết hoặc liên kết HTTP(S)')
      return
    }
    if (
      effectiveAt &&
      expiresAt &&
      Date.parse(effectiveAt) >= Date.parse(expiresAt)
    ) {
      onNotice('Thời điểm hết hiệu lực phải sau thời điểm bắt đầu')
      return
    }

    const data = {
      category,
      locale,
      title,
      summary,
      contentBody: contentBody || null,
      externalUrl: externalUrl || null,
      effectiveAt: toIsoOrNull(effectiveAt),
      expiresAt: toIsoOrNull(expiresAt),
    }
    const fingerprint = JSON.stringify(data)
    if (createAttempt.current?.fingerprint !== fingerprint) {
      createAttempt.current = { fingerprint, key: crypto.randomUUID() }
    }
    createMutation.mutate({ data, idempotencyKey: createAttempt.current.key })
  }

  const closeCreateForm = () => {
    setShowCreateForm(false)
    requestAnimationFrame(() => addButton.current?.focus())
  }

  const archiveSelected = async () => {
    if (!selectedResource || typeof detailData?.version !== 'number') return
    const confirmed = await confirmAction({
      title: 'Lưu trữ tài nguyên này?',
      description:
        'Tài nguyên sẽ không còn hiển thị với người dùng. Bạn có thể tạo phiên bản chỉnh sửa mới sau khi lưu trữ.',
      confirmLabel: 'Lưu trữ',
      tone: 'warning',
    })
    if (confirmed)
      archiveMutation.mutate({
        id: selectedResource.id,
        version: detailData.version,
      })
  }

  const deleteSelected = async () => {
    if (
      !selectedResource ||
      typeof detailData?.version !== 'number' ||
      detailData.isCorrectionDraft
    )
      return
    const confirmed = await confirmAction({
      title: 'Xóa bản nháp tài nguyên?',
      description:
        'Thao tác này không thể hoàn tác. Chỉ tài nguyên đang ở trạng thái bản nháp mới có thể bị xóa.',
      confirmLabel: 'Xóa bản nháp',
      tone: 'danger',
    })
    if (confirmed)
      deleteMutation.mutate({
        id: selectedResource.id,
        version: detailData.version,
      })
  }

  const handleCreateDialogKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
  ) => {
    if (event.key === 'Escape') {
      closeCreateForm()
      return
    }
    if (event.key !== 'Tab') return
    const focusable = Array.from(
      createDialog.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
      ) ?? [],
    )
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  if (isLoading) {
    return (
      <div className="admin-content-manager">
        <div className="role-heading acm-heading">
          <div>
            <span className="eyebrow">Quản trị nền tảng</span>
            <h1>Tài nguyên tự chăm sóc</h1>
            <p>Đang tải...</p>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="admin-content-manager">
        <div className="role-heading acm-heading">
          <div>
            <span className="eyebrow">Quản trị nền tảng</span>
            <h1>Tài nguyên tự chăm sóc</h1>
            <p style={{ color: 'red' }}>Lỗi khi tải dữ liệu</p>
          </div>
        </div>
      </div>
    )
  }

  const publishedCount = resources.filter(
    (r) => r.status === 'PUBLISHED',
  ).length
  const draftCount = resources.filter((r) => r.status === 'DRAFT').length
  const archivedCount = resources.filter((r) => r.status === 'ARCHIVED').length

  return (
    <div className="admin-content-manager">
      {showCreateForm && (
        <div className="acm-modal-overlay" onClick={closeCreateForm}>
          <div
            ref={createDialog}
            className="acm-modal-content"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-resource-title"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={handleCreateDialogKeyDown}
          >
            <header>
              <h2 id="create-resource-title">Tạo tài nguyên mới</h2>
              <button autoFocus onClick={closeCreateForm} aria-label="Đóng">
                ✕
              </button>
            </header>
            <form onSubmit={handleCreateSubmit}>
              <label>
                <span>
                  Danh mục <em>*</em>
                </span>
                <select name="category" required>
                  <option value="">-- Chọn danh mục --</option>
                  <option value="BREATHING">Thở</option>
                  <option value="MEDITATION">Thiền</option>
                  <option value="ARTICLE">Bài viết</option>
                  <option value="VIDEO">Video</option>
                  <option value="JOURNALING">Nhật ký</option>
                  <option value="COMMUNITY">Cộng đồng</option>
                </select>
              </label>
              <label>
                <span>Ngôn ngữ (BCP 47)</span>
                <input
                  name="locale"
                  defaultValue="vi-VN"
                  required
                  pattern="[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*"
                />
              </label>
              <label>
                <span>
                  Tiêu đề <em>*</em>
                </span>
                <input
                  name="title"
                  type="text"
                  maxLength={255}
                  required
                  placeholder="Nhập tiêu đề tài nguyên"
                />
              </label>
              <label>
                <span>
                  Mô tả ngắn <em>*</em>
                </span>
                <textarea
                  name="summary"
                  rows={3}
                  required
                  placeholder="Mô tả ngắn gọn về nội dung"
                />
              </label>
              <label>
                <span>Nội dung chi tiết</span>
                <textarea
                  name="contentBody"
                  rows={5}
                  placeholder="Nội dung đầy đủ (hoặc để trống nếu dùng liên kết bên ngoài)"
                />
              </label>
              <label>
                <span>Liên kết bên ngoài</span>
                <input
                  name="externalUrl"
                  type="url"
                  placeholder="https://..."
                />
              </label>
              <label>
                <span>Hiệu lực từ</span>
                <input name="effectiveAt" type="datetime-local" />
              </label>
              <label>
                <span>Hết hiệu lực</span>
                <input name="expiresAt" type="datetime-local" />
              </label>
              <footer>
                <button type="button" onClick={closeCreateForm}>
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={createMutation.isPending}
                >
                  {createMutation.isPending ? 'Đang tạo...' : 'Tạo bản nháp'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      <div className="role-heading acm-heading">
        <div>
          <span className="eyebrow">Quản trị nền tảng</span>
          <h1>Tài nguyên tự chăm sóc</h1>
          <p>Quản lý bản nháp và nội dung đã được rà soát, công bố.</p>
        </div>
        <button
          ref={addButton}
          className="btn-primary"
          onClick={() => setShowCreateForm(true)}
        >
          + Thêm tài nguyên
        </button>
      </div>

      <section className="acm-overview" aria-label="Tổng quan nội dung">
        <article className="acm-overview-primary">
          <span>Nội dung đang hiển thị</span>
          <strong>{publishedCount}</strong>
          <p>Tài nguyên đã được công bố</p>
        </article>
        <article>
          <span>Bản nháp</span>
          <strong>{draftCount}</strong>
          <p>Chưa hiển thị với người dùng</p>
        </article>
        <article>
          <span>Đã lưu trữ</span>
          <strong>{archivedCount}</strong>
          <p>Không còn hiển thị</p>
        </article>
        <aside>
          <i aria-hidden="true">✓</i>
          <div>
            <strong>Nội dung đang hoạt động ổn định</strong>
            <small>Chỉ hiển thị phiên bản đã được rà soát</small>
          </div>
        </aside>
      </section>

      <section className="acm-workspace">
        <nav className="acm-tabs" aria-label="Loại nội dung">
          <button className="active">
            <span aria-hidden="true">▣</span>
            <div>
              <strong>Tài nguyên tự chăm sóc</strong>
              <small>Bài tập và nội dung hướng dẫn</small>
            </div>
            <b>{resources.length}</b>
          </button>
        </nav>

        <div className="acm-body">
          <aside className="acm-library">
            <header>
              <div>
                <span>DANH SÁCH</span>
                <h2>Thư viện nội dung</h2>
              </div>
              <b>{filtered.length}</b>
            </header>
            <label className="acm-search">
              <span aria-hidden="true">⌕</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Tìm theo tên hoặc trạng thái..."
              />
            </label>
            <div className="acm-items">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  className={activeId === item.id ? 'selected' : ''}
                  onClick={() => setSelectedId(item.id)}
                >
                  <span className="acm-item-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="acm-item-copy">
                    <strong>{item.title}</strong>
                    <small>{item.meta}</small>
                    <em>
                      {item.id.slice(-8).toUpperCase()} · Cập nhật{' '}
                      {formatDate(item.updatedAt ?? null)}
                    </em>
                  </span>
                  <span
                    className={`acm-status ${item.status === 'DRAFT' ? 'draft' : ''}`}
                  >
                    <i />
                    {statusLabels[item.status]}
                  </span>
                  <b aria-hidden="true">→</b>
                </button>
              ))}
            </div>
          </aside>

          {selectedResource && detailLoading && (
            <p role="status">Đang tải chi tiết tài nguyên...</p>
          )}
          {selectedResource && detailError && (
            <div role="alert">
              <p>Không thể tải chi tiết tài nguyên.</p>
              <button
                onClick={() =>
                  queryClient.invalidateQueries({
                    queryKey: ['admin', 'resources', activeId],
                  })
                }
              >
                Thử lại
              </button>
            </div>
          )}
          {selectedResource && reconcilingId === selectedResource.id && (
            <p role="status">
              Tài nguyên đã được thay đổi ở nơi khác. Đang tải phiên bản mới
              nhất...
            </p>
          )}
          {selectedResource &&
            detailData &&
            typeof detailData.version === 'number' &&
            reconcilingId !== selectedResource.id && (
              <ResourceEditor
                key={`${detailData.id}:${detailData.version}`}
                resource={selectedResource}
                detail={detailData}
                onArchive={() => void archiveSelected()}
                onCreateVersion={() =>
                  createVersionMutation.mutate({
                    id: selectedResource.id,
                    version: detailData.version as number,
                  })
                }
                onDelete={() => void deleteSelected()}
                onPublish={() =>
                  publishMutation.mutate({
                    id: selectedResource.id,
                    version: detailData.version as number,
                  })
                }
                onReview={(decision) =>
                  reviewMutation.mutate({
                    id: selectedResource.id,
                    version: detailData.version as number,
                    decision,
                  })
                }
                onUpdate={(data) =>
                  updateMutation.mutate({
                    id: selectedResource.id,
                    version: detailData.version as number,
                    data,
                  })
                }
                archivePending={archiveMutation.isPending}
                createVersionPending={createVersionMutation.isPending}
                deletePending={deleteMutation.isPending}
                publishPending={publishMutation.isPending}
                reviewPending={reviewMutation.isPending}
                updatePending={updateMutation.isPending}
              />
            )}
        </div>
      </section>
    </div>
  )
}
