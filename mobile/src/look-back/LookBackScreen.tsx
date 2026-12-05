import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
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
import { useOwnerClient } from '@/parity/use-owner-client'
import { createLookBackApi } from './look-back-api'
import { pickableChapters } from './look-back-chapters.generated'

const narration = {
  IMPROVING:
    'Tuần sau bạn ghi nhận cảm xúc nhẹ nhõm hơn tuần đầu. Mình cùng nhìn lại những điều đã đồng hành với bạn.',
  STEADY: 'Cảm xúc bạn ghi nhận khá đều trong khoảng thời gian này.',
  HARDER:
    'Khoảng thời gian sau có vẻ nặng hơn với bạn. Bạn có thể xem lại kế hoạch hoặc tìm thêm sự đồng hành.',
  SPARSE:
    'Chưa có đủ ghi nhận để so sánh hai tuần. Bạn vẫn có thể nhìn lại từng ngày đã lưu.',
  UNKNOWN:
    'Chưa thể đọc nguồn cảm xúc. Các phần khác có dữ liệu vẫn được giữ bên dưới.',
}
const labels = ['Rất tệ', 'Không tốt', 'Bình thường', 'Tốt', 'Rất tốt']
const count = (n: number | null) => (n === null ? 'Chưa có dữ liệu' : String(n))
export default function LookBackScreen() {
  const client = useOwnerClient(),
    { session } = useSession()
  const [api] = useState(() => createLookBackApi(client, session!.subject))
  const [window, setWindow] = useState<{ from: string; to: string }>()
  const query = useQuery({
    queryKey: ['look-back', session?.subject, window?.from, window?.to],
    queryFn: ({ signal }) => api(signal, window),
    retry: false,
  })
  const data = query.data
  return (
    <FeatureScreen
      title="Nhìn lại hành trình"
      description="Cùng xem lại cảm xúc, những hoạt động đã làm và các bước bạn đã đi qua."
      actions={
        <Action label="Làm mới" quiet onPress={() => void query.refetch()} />
      }
    >
      {query.isPending ? (
        <Loading />
      ) : !data ? (
        <Card>
          <Note>Chưa tải được hành trình của bạn.</Note>
          <Action label="Thử lại" onPress={() => void query.refetch()} />
        </Card>
      ) : (
        <>
          <View style={s.group}>
            <Action
              label="Gần đây"
              quiet={Boolean(window)}
              onPress={() => setWindow(undefined)}
            />
            {pickableChapters(data.journey).map((chapter) => (
              <Action
                key={chapter.summaryId}
                label={`Chặng ${chapter.number}`}
                quiet={window?.from !== chapter.startLocalDate}
                onPress={() =>
                  setWindow({
                    from: chapter.startLocalDate,
                    to: chapter.endLocalDate,
                  })
                }
              />
            ))}
          </View>
          <Card
            title={`${data.startLocalDate.slice(8)}/${data.startLocalDate.slice(5, 7)} – ${data.asOfLocalDate.slice(8)}/${data.asOfLocalDate.slice(5, 7)}`}
          >
            <Note>{narration[data.narrative]}</Note>
            {data.partial && (
              <Note>
                Một số nguồn chưa đọc được. Các số liệu còn thiếu không được
                tính thành 0.
              </Note>
            )}
          </Card>
          <Card title="Nhịp cảm xúc">
            <View
              style={chart.chart}
              accessibilityLabel="Cảm xúc theo từng ngày"
            >
              {data.days.map((day) => (
                <View
                  key={day.localDate}
                  style={chart.column}
                  accessible
                  accessibilityLabel={`${day.localDate}: ${day.emotionLevel === null ? 'Chưa ghi nhận' : labels[day.emotionLevel - 1]}`}
                >
                  <View style={chart.track}>
                    <View
                      style={[
                        chart.bar,
                        {
                          height:
                            day.emotionLevel === null
                              ? 3
                              : day.emotionLevel * 18,
                          opacity: day.emotionLevel === null ? 0.15 : 1,
                        },
                      ]}
                    />
                  </View>
                  <Text style={chart.day}>{day.localDate.slice(8)}</Text>
                </View>
              ))}
            </View>
            <Note>
              Biểu đồ thể hiện cảm xúc đã ghi nhận; ngày trống được giữ trống.
            </Note>
          </Card>
          <Card title="Hai tuần của bạn">
            {data.weeks.map((week, index) => (
              <View key={index} style={s.stack}>
                <Text style={s.title}>
                  {index === 0 ? 'Tuần đầu' : 'Tuần sau'}
                </Text>
                <Row label="Ngày ghi cảm xúc" value={count(week.checkInDays)} />
                <Row
                  label="Ngày viết nhật ký"
                  value={count(week.journalDays)}
                />
                <Row
                  label="Hoạt động đã làm"
                  value={count(week.supportCompleted)}
                />
                <Row
                  label="Hoạt động bỏ qua"
                  value={count(week.supportSkipped)}
                />
              </View>
            ))}
          </Card>
          {data.screening.length > 0 && (
            <Card title="Kết quả sàng lọc đã lưu">
              {data.screening.map((item) => (
                <View key={item.instrument} style={s.stack}>
                  <Row
                    label={item.instrument === 'PHQ9' ? 'PHQ-9' : 'GAD-7'}
                    value={`${item.previous.score} → ${item.current.score} điểm`}
                  />
                  <Note>
                    {item.direction === 'LOWER'
                      ? 'Điểm thấp hơn lần trước.'
                      : item.direction === 'HIGHER'
                        ? 'Điểm cao hơn lần trước.'
                        : 'Điểm không đổi.'}{' '}
                    Kết quả sàng lọc không phải chẩn đoán.
                  </Note>
                </View>
              ))}
            </Card>
          )}
          {data.completedSessions !== null && (
            <Card title="Sự đồng hành">
              <Row
                label="Buổi tư vấn đã hoàn tất"
                value={String(data.completedSessions)}
              />
              <Action
                label="Xem lịch hẹn"
                quiet
                onPress={() => router.push('/(user)/appointments')}
              />
            </Card>
          )}
          {data.conversations && data.conversations.length > 0 && (
            <Card title="Những cuộc trò chuyện cùng Mầm">
              {data.conversations.map((item) => (
                <Action
                  key={item.id}
                  label={item.title ?? 'Cuộc trò chuyện'}
                  quiet
                  onPress={() =>
                    router.push({
                      pathname: '/(user)/ai-companion',
                      params: { conversationId: item.id },
                    })
                  }
                />
              ))}
            </Card>
          )}
          {data.journey?.chapters.map((chapter) => (
            <Card
              key={chapter.summaryId}
              title={`Chặng ${chapter.number} · ${chapter.startLocalDate} – ${chapter.endLocalDate}`}
            >
              <Row
                label="Ngày ghi cảm xúc"
                value={count(chapter.checkInDays)}
              />
              <Row
                label="Hoạt động hoàn tất"
                value={count(chapter.support.completed)}
              />
              {chapter.reflections.map((item) => (
                <View key={item.occurrenceId} style={s.stack}>
                  <Note>
                    {item.helpfulness === 'VERY_HELPFUL'
                      ? 'Bạn thấy rất hữu ích'
                      : 'Bạn thấy hữu ích'}
                    {item.localDate ? ` · ${item.localDate}` : ''}
                  </Note>
                  {item.reflection && <Note>{item.reflection}</Note>}
                  {item.resourceId && (
                    <Action
                      label="Xem lại tài nguyên"
                      quiet
                      onPress={() =>
                        router.push({
                          pathname: '/(user)/resources/[resourceId]',
                          params: { resourceId: item.resourceId! },
                        })
                      }
                    />
                  )}
                </View>
              ))}
            </Card>
          ))}
          <Action
            label="Tiếp tục kế hoạch hôm nay"
            onPress={() => router.push('/(user)/support-plan')}
          />
          <Action
            label="Xem các gợi ý hỗ trợ đã lưu"
            quiet
            onPress={() => router.push('/(user)/support-guide-history')}
          />
          {data.professionalPointer && (
            <Action
              label="Tìm chuyên gia đồng hành"
              quiet
              onPress={() => router.push('/(user)/specialists')}
            />
          )}
        </>
      )}
    </FeatureScreen>
  )
}
const chart = StyleSheet.create({
  chart: { flexDirection: 'row', gap: 3, justifyContent: 'space-between' },
  column: { flex: 1, alignItems: 'center', minWidth: 0, gap: 6 },
  track: { height: 94, justifyContent: 'flex-end', width: '80%' },
  bar: { backgroundColor: '#386A52', borderRadius: 5 },
  day: { fontSize: 10, color: '#52665C' },
})
