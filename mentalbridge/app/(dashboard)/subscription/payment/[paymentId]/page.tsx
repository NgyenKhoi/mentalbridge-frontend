import PaymentPageContent from './PaymentPageContent'

export default async function PaymentPage({
  params,
}: Readonly<{ params: Promise<{ paymentId: string }> }>) {
  const { paymentId } = await params
  // Keyed so "Tạo mã mới" (same page, new payment id) starts from a clean state.
  return <PaymentPageContent key={paymentId} paymentId={paymentId} />
}
