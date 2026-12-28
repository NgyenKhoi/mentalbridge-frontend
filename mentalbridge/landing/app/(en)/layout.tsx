import { landingCopyEn } from '@/components/landing-copy/en'
import LandingDocument from '../../components/LandingDocument'
import { landingMetadata } from '../../components/metadata'

export const metadata = landingMetadata(
  'MentalBridge — A bridge to feeling calmer',
  'A mental health screening platform with private, caring support.',
)

export default function EnglishLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <LandingDocument lang="en" crisisCopy={landingCopyEn.crisis}>
      {children}
    </LandingDocument>
  )
}
