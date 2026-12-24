// "Nhờ Mầm giúp" (the button in the /specialists and /support-plan headers): the two things Mầm can do from either page,
// as one ask in her own bubble. A choice is a plain link to the other page or a click on this page's own flow.
import { ASK_MOTION } from './assist-motion'
import type { MamAssistSpec } from './mam-assist'

type Choice = Readonly<{ href?: string; onClick?: () => void }>

export const BOOK_HREF = '/specialists?mam=book'
export const TASKS_HREF = '/support-plan?mam=tasks'

export const helpSpec = ({
  book,
  tasks,
  onLater,
}: Readonly<{
  book: Choice
  tasks: Choice
  onLater: () => void
}>): MamAssistSpec => ({
  key: 'help',
  text: 'Bạn muốn Mầm giúp gì nè?',
  motion: ASK_MOTION,
  onLater,
  body: {
    kind: 'note',
    status: 'Chọn việc Mầm giúp',
    tone: 'plain',
    buttons: [
      { label: 'Đặt lịch với chuyên gia', tone: 'primary', ...book },
      {
        label: 'Làm các việc còn lại trong kế hoạch',
        tone: 'secondary',
        ...tasks,
      },
      { label: 'Để sau', tone: 'later', onClick: onLater },
    ],
  },
})
