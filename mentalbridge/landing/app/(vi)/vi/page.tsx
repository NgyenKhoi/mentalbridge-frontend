import { landingCopyVi } from '@/components/landing-copy/vi'
import LandingPage from '../../../components/LandingPage'

export default function VietnameseHome() {
  return (
    <LandingPage
      copy={landingCopyVi}
      languageSwitch={{ label: 'English', href: '/', hrefLang: 'en' }}
    />
  )
}
