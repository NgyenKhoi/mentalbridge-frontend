import { landingCopyEn } from '@/components/landing-copy/en'
import LandingPage from '../../components/LandingPage'

export default function EnglishHome() {
  return (
    <LandingPage
      copy={landingCopyEn}
      languageSwitch={{ label: 'Tiếng Việt', href: '/vi/', hrefLang: 'vi' }}
    />
  )
}
