import type { NextRequest } from 'next/server'
import { uploadDisputeEvidenceImage } from '@/lib/consultation/appointment-dispute-bff'

type Context =
  RouteContext<'/api/consultation/appointments/[appointmentId]/dispute/evidence-images'>

export async function POST(request: NextRequest, context: Context) {
  const { appointmentId } = await context.params
  return uploadDisputeEvidenceImage(request, appointmentId)
}
