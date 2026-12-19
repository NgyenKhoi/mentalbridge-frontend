import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

import {
  ChoiceRow,
  CommunityButton,
  CommunityHeader,
  CommunityMessage,
  IconButton,
  Reveal,
  SkeletonGroup,
  SkeletonRow,
  communityText,
  useCommunityAction,
} from '@/community/community-ui'
import { Txt } from '@/theme/dashboard'
import { spacing } from '@/theme/tokens'
import { communityColors } from '@/community/community-theme'
import type { CommunityChatApi } from './community-chat-api'
import type { ChatPrivacy, Versioned } from './community-chat-contract'
import {
  ChatBanner,
  ChatFrame,
  ChatUnavailable,
  chatInput,
} from './community-chat-ui'

function PrivacyEditor({
  api,
  initial,
  header,
  saved,
  onSaved,
}: Readonly<{
  api: CommunityChatApi
  initial: Versioned<{ version: string; preferences: ChatPrivacy }>
  header: ReactNode
  saved: boolean
  onSaved: () => Promise<unknown>
}>) {
  const [draft, setDraft] = useState(initial.value.preferences)
  const action = useCommunityAction()
  return (
    <ChatFrame
      header={header}
      footer={
        <View style={styles.footer}>
          {action.error && <CommunityMessage>{action.error}</CommunityMessage>}
          <CommunityButton
            variant="primary"
            label="Lưu quyền riêng tư"
            disabled={action.busy}
            onPress={() =>
              void action.run(async () => {
                await api.savePrivacy(draft, initial.etag)
                await onSaved()
              })
            }
          />
        </View>
      }
    >
      {saved && (
        <ChatBanner icon="check-circle-outline">
          Đã lưu quyền riêng tư trò chuyện.
        </ChatBanner>
      )}
      <Reveal step={1} style={chatInput.card}>
        <Txt accessibilityRole="header" style={communityText.section}>
          Ai có thể bắt đầu trò chuyện?
        </Txt>
        {(
          [
            { value: 'APPROVAL_REQUIRED', label: 'Cần tôi chấp nhận' },
            { value: 'ANYONE', label: 'Cho phép nhắn trực tiếp' },
          ] as const
        ).map((option) => (
          <ChoiceRow
            key={option.value}
            label={option.label}
            selected={draft.directMessagePolicy === option.value}
            disabled={action.busy}
            onPress={() =>
              setDraft({ ...draft, directMessagePolicy: option.value })
            }
          />
        ))}
      </Reveal>
    </ChatFrame>
  )
}
export function CommunityChatPrivacy({
  api,
  subject,
  onBack,
}: Readonly<{ api: CommunityChatApi; subject: string; onBack: () => void }>) {
  const [saved, setSaved] = useState(false)
  const query = useQuery({
    queryKey: ['community-chat', subject, 'privacy'],
    queryFn: () => api.privacy(),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
  const header = (
    <CommunityHeader
      padded
      title="Quyền riêng tư trò chuyện"
      backLabel="Về tin nhắn"
      onBack={onBack}
      right={
        <IconButton
          icon="refresh"
          label="Tải lại cài đặt, bỏ bản nháp"
          disabled={query.isFetching}
          onPress={() => {
            setSaved(false)
            void query.refetch()
          }}
        />
      }
    />
  )
  if (query.isFetching || query.isError || !query.data)
    return (
      <ChatFrame header={header}>
        {query.isFetching ? (
          <SkeletonGroup label="Đang kiểm tra cài đặt…">
            <SkeletonRow size={44} />
            <SkeletonRow size={44} />
            <SkeletonRow size={44} />
          </SkeletonGroup>
        ) : (
          <ChatUnavailable onRetry={() => void query.refetch()} />
        )}
      </ChatFrame>
    )
  return (
    <PrivacyEditor
      key={query.data.value.version}
      api={api}
      initial={query.data}
      header={header}
      saved={saved}
      onSaved={async () => {
        await query.refetch({ throwOnError: true })
        setSaved(true)
      }}
    />
  )
}

const styles = StyleSheet.create({
  footer: {
    backgroundColor: communityColors.background,
    borderTopColor: communityColors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
})
