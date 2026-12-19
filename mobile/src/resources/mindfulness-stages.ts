import type { ResourceDetail } from './resource-contract'
import { resourceActions, structuredResourceContent } from './resource-model'

export const mindfulnessDuration = 180

export function isMindfulnessResource(resource: ResourceDetail) {
  // Match the web's featured experience; other grounding guides keep their flow.
  return (
    resource.id === '00000000-0000-4000-8000-000000000222' ||
    resource.title
      .trim()
      .toLocaleLowerCase('vi-VN')
      .includes('nhận biết hiện tại')
  )
}

export function mindfulnessStages(resource: ResourceDetail) {
  const actions = resourceActions(resource)
  const reviewed = structuredResourceContent(resource).steps
  const labels =
    actions.length >= 4
      ? actions.map((action) => action.label)
      : reviewed.length >= 4
        ? reviewed
        : [
            'Nhận biết một điều đang thấy',
            'Nhận biết một âm thanh',
            'Nhận biết một cảm giác chạm',
            'Quay về hoạt động đang làm',
          ]
  return [
    {
      title: 'Nhận biết xung quanh',
      icon: 'eye-outline' as const,
      labels: labels.slice(0, 2),
      instructions: [
        'Dừng lại một nhịp. Nhìn quanh và chọn một vật ở gần bạn để quan sát.',
        'Gọi tên trong đầu màu sắc, hình dạng hoặc ánh sáng trên vật đó.',
        'Lắng nghe một âm thanh gần hay xa. Nếu xao nhãng, đưa chú ý về điều bạn thấy hoặc nghe.',
      ],
    },
    {
      title: 'Cảm nhận điểm chạm',
      icon: 'crosshairs-gps' as const,
      labels: labels.slice(2, 3),
      instructions: [
        'Chọn một điểm tựa đang có: bàn chân trên sàn, lưng trên ghế hoặc tay trên đùi.',
        'Chú ý cảm giác tại đó: sức nặng, nhiệt độ hoặc bề mặt đang chạm vào cơ thể.',
        'Giữ chú ý trong vài nhịp thở. Khi tâm trí đi xa, nhẹ nhàng trở lại điểm chạm.',
      ],
    },
    {
      title: 'Quay về việc đang làm',
      icon: 'leaf' as const,
      labels: labels.slice(3),
      instructions: [
        'Nhận ra việc bạn đang làm trước khi dừng lại và chọn một bước nhỏ để tiếp tục.',
        'Làm bước đó chậm rãi; cảm nhận chuyển động của tay, chân hoặc cơ thể.',
        'Nếu bị phân tâm, ghi nhận điều đó rồi quay về thao tác đang làm.',
      ],
    },
  ] as const
}
