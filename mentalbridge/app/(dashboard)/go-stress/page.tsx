import { StressSession } from '@/features/stress/StressSession'
import { isQuickTool } from '@/features/stress/stress-model'

export default async function GoStressPage({
  searchParams,
}: PageProps<'/go-stress'>) {
  const { tool, quick } = await searchParams
  const initialTool = isQuickTool(tool) ? tool : null
  return <StressSession initialTool={initialTool} quick={quick === '1'} />
}
