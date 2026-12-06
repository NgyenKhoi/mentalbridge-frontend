// Mầm's time of day (owner 2026-12-06): the same 14-day pattern gets a line and one small activity that fit the
// local hour. Same copy rules as mam-lines.ts: tớ/bạn, at most 90 characters, no digit, no banned word. A line
// names the pattern and invites; it never infers a cause or a need ("bạn chưa uống nước").
import type { MamLineAction } from './mam-lines'
import type { MamTrajectoryState } from './mam-trajectory'

export type MamDaypart = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'LATE_NIGHT'

/** The device's local hour: 05–12 morning, 12–18 afternoon, 18–22 evening, 22–05 late night. */
export function mamDaypart(date: Date = new Date()): MamDaypart {
  const hour = date.getHours()
  if (hour >= 5 && hour < 12) return 'MORNING'
  if (hour >= 12 && hour < 18) return 'AFTERNOON'
  if (hour >= 18 && hour < 22) return 'EVENING'
  return 'LATE_NIGHT'
}

export type MamDaypartGroup =
  | 'FLAT'
  | 'LOW_SUDDEN'
  | 'LOW_PERSISTENT'
  | 'IMPROVING'
  | 'STEADY_GOOD'
  | 'NO_DATA'

type MamDaypartLine = Readonly<{ text: string; action?: MamLineAction }>

const PLAN_TODAY: MamLineAction = {
  href: '/support-plan',
  label: 'Xem việc hôm nay',
}
const WRITE_A_FEW: MamLineAction = { href: '/journal', label: 'Viết vài dòng' }

export const MAM_DAYPART_LINES: Record<
  MamDaypartGroup,
  Partial<Record<MamDaypart, MamDaypartLine>>
> = {
  FLAT: {
    MORNING: {
      text: 'Mấy hôm nay khá đều đều nè. Sáng nay vươn vai, đón chút nắng cùng tớ nha?',
    },
    AFTERNOON: {
      text: 'Mấy hôm nay hơi đều đều nhỉ. Chiều nay đi dạo vài phút đổi gió không?',
    },
    EVENING: {
      text: 'Một ngày êm êm nữa nè. Tối nay mở bài nhạc bạn thích rồi thả lỏng nha.',
    },
    LATE_NIGHT: {
      text: 'Khuya rồi nè. Đọc vài trang sách rồi nghỉ cùng tớ nha.',
    },
  },
  LOW_SUDDEN: {
    MORNING: {
      text: 'Hôm nay có vẻ hơi nặng nè. Ngồi với tớ một chút, uống ngụm nước đã nha.',
    },
    AFTERNOON: {
      text: 'Hôm nay hơi chùng xuống nhỉ. Thở chậm cùng tớ vài nhịp nha?',
    },
    EVENING: {
      text: 'Hôm nay không dễ nhỉ. Tối nay nghe nhạc nhẹ, để tớ ngồi cạnh nha.',
    },
    LATE_NIGHT: {
      text: 'Khuya rồi mà lòng còn nặng nhỉ. Thở chậm cùng tớ vài nhịp nha.',
    },
  },
  LOW_PERSISTENT: {
    MORNING: {
      text: 'Mấy hôm nay bạn mệt nhiều. Sáng nay ăn chút gì ấm bụng trước đã nha.',
    },
    AFTERNOON: {
      text: 'Mấy hôm nay nặng rồi. Chiều nay mình chỉ làm một việc thật nhỏ thôi nha.',
      action: PLAN_TODAY,
    },
    EVENING: {
      text: 'Mấy hôm nay vất vả rồi. Tối nay nhắn cho một người thân xem sao nha?',
    },
    LATE_NIGHT: {
      text: 'Khuya rồi, tớ vẫn ở cạnh bạn. Mình không cần nghĩ hết tối nay đâu.',
    },
  },
  IMPROVING: {
    MORNING: {
      text: 'Bạn đang nhẹ dần lên nè. Sáng nay giãn cơ chút để giữ nhịp nha?',
    },
    AFTERNOON: {
      text: 'Mấy hôm nay khá hơn rồi nè. Chiều nay ra ngoài đi dạo một vòng không?',
    },
    EVENING: {
      text: 'Mấy ngày gần đây nhẹ hơn rồi. Ghi lại một điều tốt hôm nay cho nhớ nha.',
      action: WRITE_A_FEW,
    },
    LATE_NIGHT: {
      text: 'Hôm nay ổn hơn rồi nè. Giờ nghỉ ngơi để mai giữ nhịp nha.',
    },
  },
  STEADY_GOOD: {
    MORNING: {
      text: 'Mấy hôm nay bạn giữ nhịp tốt ghê. Chào ngày mới thật tươi nha ✨',
    },
    AFTERNOON: {
      text: 'Mấy ngày liền ổn rồi nè. Chiều nay làm gì vui vui cùng tớ không?',
    },
    EVENING: {
      text: 'Nhịp mấy hôm nay dễ chịu ghê. Tối nay thưởng mình một bài nhạc nha.',
    },
    LATE_NIGHT: {
      text: 'Hôm nay cũng ổn nè. Chúc bạn ngủ ngon, mai gặp lại nha.',
    },
  },
  // No late-night line: without a pattern Mầm does not speak first at night.
  NO_DATA: {
    MORNING: {
      text: 'Chào buổi sáng nè. Hôm nay bạn thấy sao, ghi lại cho tớ biết nha?',
    },
    AFTERNOON: {
      text: 'Chào bạn nè. Ghé ghi lại cảm xúc hôm nay cho tớ biết nha.',
    },
    EVENING: {
      text: 'Tối rồi nè. Hôm nay của bạn thế nào? Kể tớ nghe một chút nha.',
    },
  },
}

const GROUP_OF: Partial<Record<MamTrajectoryState, MamDaypartGroup>> = {
  FLAT: 'FLAT',
  FIRST_LOW: 'LOW_SUDDEN',
  DIP_AFTER_GOOD: 'LOW_SUDDEN',
  PERSISTENT_LOW: 'LOW_PERSISTENT',
  IMPROVING: 'IMPROVING',
  STEADY_GOOD: 'STEADY_GOOD',
  NO_DATA: 'NO_DATA',
}

/**
 * The timed line for a state now, or null. BOUNCE_BACK and WELCOME_BACK keep their own lines. A cheering state on a
 * look-back that does not allow cheering speaks the flat line instead. `voice` is the state whose animation goes with it.
 */
export function mamDaypartLine(
  state: MamTrajectoryState,
  daypart: MamDaypart,
  cheerable: boolean,
): Readonly<{
  key: string
  voice: MamTrajectoryState
  line: MamDaypartLine
}> | null {
  let group = GROUP_OF[state]
  if (!group) return null
  if ((group === 'IMPROVING' || group === 'STEADY_GOOD') && !cheerable)
    group = 'FLAT'
  const line = MAM_DAYPART_LINES[group][daypart]
  if (!line) return null
  return {
    key: `${group}_${daypart}`,
    voice: group === 'FLAT' || group === 'NO_DATA' ? 'FLAT' : state,
    line,
  }
}
