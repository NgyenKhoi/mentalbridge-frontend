import { notFound } from 'next/navigation'

import { StressChapterReport } from '@/features/chapter-report/StressChapterReport'

export default async function ChapterReportPage({
  params,
}: PageProps<'/chang/[startedOn]'>) {
  const { startedOn } = await params
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startedOn)) notFound()
  return <StressChapterReport key={startedOn} startedOn={startedOn} />
}
