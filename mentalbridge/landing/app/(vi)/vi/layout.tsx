import LandingDocument from '../../../components/LandingDocument'
import { landingMetadata } from '../../../components/metadata'

export const metadata = landingMetadata(
  'MentalBridge — Cây cầu đến sự an yên',
  'Nền tảng sàng lọc sức khỏe tâm thần, đồng hành riêng tư và thấu cảm.',
)

export default function VietnameseLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <LandingDocument lang="vi">{children}</LandingDocument>
}
