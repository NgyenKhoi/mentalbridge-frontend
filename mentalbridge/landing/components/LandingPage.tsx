import Barriers from '@/components/Barriers'
import Cta from '@/components/Cta'
import Features from '@/components/Features'
import Footer from '@/components/Footer'
import Header from '@/components/Header'
import Hero from '@/components/Hero'
import type { LandingCopy } from '@/components/landing-copy/vi'
import Journey from '@/components/Journey'
import Preloader from '@/components/Preloader'
import RiskLevels from '@/components/RiskLevels'
import ScrollReveal from '@/components/ScrollReveal'
import Showcase from '@/components/Showcase'

export default function LandingPage({
  copy,
  languageSwitch,
}: Readonly<{
  copy: LandingCopy
  languageSwitch: { label: string; href: string; hrefLang: string }
}>) {
  return (
    <>
      <Preloader copy={copy.preloader} />
      <a className="skip-link" href="#top">
        {copy.page.skipLink}
      </a>
      <Header copy={copy.header} languageSwitch={languageSwitch} />
      <main id="top" className="marketing-page">
        <Hero copy={copy.hero} />
        <Showcase copy={copy.showcase} />
        <Barriers copy={copy.barriers} />
        <Journey copy={copy.journey} />
        <Features copy={copy.features} />
        <RiskLevels copy={copy.riskLevels} />
        <Cta copy={copy.cta} />
      </main>
      <Footer copy={copy.footer} storyHref="#journey" />
      <ScrollReveal />
    </>
  )
}
