import type { ExpertGroup } from './messages-model'

/** Who reads the messages page: a USER sees their specialists, a SPECIALIST sees their clients. */
export type MessagesViewer = 'USER' | 'SPECIALIST'

export const VIEWER_COPY = {
  USER: {
    base: '/messages',
    groupParam: 'specialist',
    title: 'Tin nhắn với chuyên gia',
    intro: 'Xem lại tin nhắn, tóm tắt và bước tiếp theo sau mỗi buổi tư vấn.',
    emptyText: 'Cuộc trò chuyện mở khi bạn có lịch hẹn với chuyên gia.',
    emptyAction: { href: '/specialists', label: 'Tìm chuyên gia' },
    filterLabel: 'Lọc danh sách chuyên gia',
    searchLabel: 'Tìm chuyên gia',
    noMatch: 'Không có chuyên gia phù hợp',
    noMatchHint: 'Thử đổi từ khóa hoặc xem tất cả chuyên gia.',
    back: 'Tất cả chuyên gia',
    noSummary: 'Chuyên gia chưa gửi tóm tắt cho buổi này.',
  },
  SPECIALIST: {
    base: '/specialist/messages',
    groupParam: 'client',
    title: 'Tin nhắn với khách hàng',
    intro: 'Mở phòng chat của từng buổi và xem lại tin nhắn đã trao đổi.',
    emptyText: 'Cuộc trò chuyện mở khi khách hàng có lịch hẹn chat với bạn.',
    emptyAction: { href: '/specialist/appointments', label: 'Xem lịch hẹn' },
    filterLabel: 'Lọc danh sách khách hàng',
    searchLabel: 'Tìm khách hàng',
    noMatch: 'Không có khách hàng phù hợp',
    noMatchHint: 'Thử đổi từ khóa hoặc xem tất cả khách hàng.',
    back: 'Tất cả khách hàng',
    noSummary: 'Bạn chưa gửi tóm tắt cho buổi này.',
  },
} as const

export const conversationHref = (
  viewer: MessagesViewer,
  group: ExpertGroup,
  appointmentId?: string,
) => {
  const copy = VIEWER_COPY[viewer]
  return `${copy.base}?${copy.groupParam}=${encodeURIComponent(group.id)}${
    appointmentId ? `&appointmentId=${encodeURIComponent(appointmentId)}` : ''
  }`
}
