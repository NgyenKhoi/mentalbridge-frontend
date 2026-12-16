import { useInfiniteQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import { useSession } from '@/auth/session-context'
import { createAssessmentApi } from '@/assessment/assessment-api'
import { GuidePanel } from '@/assessment/AssessmentJourneyScreen'
import { supportGuideSchema } from '@/assessment/assessment-contract'
import { decode } from '@/parity/contracts'
import {
  Action,
  Card,
  FeatureScreen,
  Loading,
  Note,
  Row,
  dateTime,
  featureStyles as s,
} from '@/parity/feature-ui'
import { useOwnerClient } from '@/parity/use-owner-client'

const levels: Record<string, string> = {
  MINIMAL: 'Tối thiểu',
  MILD: 'Nhẹ',
  MODERATE: 'Vừa',
  MODERATELY_SEVERE: 'Khá nặng',
  SEVERE: 'Nặng',
}
const level = (value: string) => levels[value] ?? 'Chưa có mức sàng lọc'
export default function SupportGuideHistoryScreen() {
  const client = useOwnerClient(),
    { session } = useSession()
  const [api] = useState(() => createAssessmentApi(client))
  const [selected, setSelected] = useState<string>(),
    [compare, setCompare] = useState(false)
  const query = useInfiniteQuery({
    queryKey: ['support-guide-history', session?.subject],
    initialPageParam: undefined as string | undefined,
    retry: false,
    queryFn: async ({ pageParam }) =>
      decode(
        'guides',
        (
          await client.get('/api/v1/support-guides', {
            params: { limit: 10, ...(pageParam ? { cursor: pageParam } : {}) },
          })
        ).data,
      ),
    getNextPageParam: (page) => (page.hasMore ? page.nextCursor : undefined),
  })
  const items = query.data?.pages.flatMap((page) => page.items) ?? []
  const chosen = items.find((item) => item.supportGuideId === selected)
  const newest = items[0]
  return (
    <FeatureScreen
      title="Gợi ý hỗ trợ đã lưu"
      description="Mở lại từng gợi ý và so sánh với gợi ý gần nhất của bạn."
    >
      {query.isPending ? (
        <Loading />
      ) : query.isError && !query.data ? (
        <Card>
          <Note>Chưa tải được lịch sử.</Note>
          <Action label="Thử lại" onPress={() => void query.refetch()} />
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <Note>Gợi ý xuất hiện sau khi bạn hoàn tất lượt sàng lọc.</Note>
        </Card>
      ) : (
        <>
          {chosen ? (
            <>
              <Action
                label="‹ Về danh sách gợi ý"
                quiet
                onPress={() => setSelected(undefined)}
              />
              <Row
                label="Gợi ý được tạo"
                value={dateTime(chosen.generatedAt)}
              />
              {chosen.supportGuideId !== newest?.supportGuideId && (
                <Action
                  label={compare ? 'Ẩn so sánh' : 'So sánh với gợi ý gần nhất'}
                  quiet
                  onPress={() => setCompare(!compare)}
                />
              )}
              {compare &&
                newest &&
                chosen.supportGuideId !== newest.supportGuideId && (
                  <Card title="Các kết quả đã lưu">
                    {(['PHQ9', 'GAD7'] as const).map((instrument) => {
                      const before = chosen.provenance.assessmentResults.find(
                          (x) => x.instrument === instrument,
                        ),
                        after = newest.provenance.assessmentResults.find(
                          (x) => x.instrument === instrument,
                        )
                      return (
                        <Row
                          key={instrument}
                          label={instrument === 'PHQ9' ? 'PHQ-9' : 'GAD-7'}
                          value={
                            before && after
                              ? `${level(before.screeningLevel)} → ${level(after.screeningLevel)}`
                              : 'Chưa đủ kết quả để so sánh'
                          }
                        />
                      )
                    })}
                    <Note>
                      Đây là so sánh kết quả sàng lọc tự báo cáo, không phải kết
                      luận chẩn đoán.
                    </Note>
                  </Card>
                )}
              <GuidePanel
                api={api}
                guide={supportGuideSchema.parse(chosen)}
                historical
              />
            </>
          ) : (
            items.map((item, index) => (
              <Card
                key={item.supportGuideId}
                title={
                  index === 0
                    ? 'Gợi ý gần nhất'
                    : `Gợi ý ngày ${dateTime(item.generatedAt)}`
                }
              >
                <Note>{dateTime(item.generatedAt)}</Note>
                <View style={s.stack}>
                  {item.provenance.assessmentResults.map((result) => (
                    <Row
                      key={result.assessmentId}
                      label={result.instrument === 'PHQ9' ? 'PHQ-9' : 'GAD-7'}
                      value={level(result.screeningLevel)}
                    />
                  ))}
                </View>
                <Action
                  label="Xem gợi ý"
                  quiet
                  onPress={() => {
                    setSelected(item.supportGuideId)
                    setCompare(false)
                  }}
                />
              </Card>
            ))
          )}
          {!chosen && query.hasNextPage && (
            <Action
              label={query.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm gợi ý'}
              disabled={query.isFetchingNextPage}
              onPress={() => void query.fetchNextPage()}
            />
          )}
          {query.isError && query.data && (
            <>
              <Note>
                Chưa tải thêm được gợi ý. Các mục đã tải vẫn được giữ.
              </Note>
              <Action
                label="Thử tải lại"
                quiet
                onPress={() => void query.refetch()}
              />
            </>
          )}
        </>
      )}
    </FeatureScreen>
  )
}
