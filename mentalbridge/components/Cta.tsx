import Link from 'next/link'
import { landingCopyVi, type LandingCopy } from '@/components/landing-copy/vi'
import MagneticButton from '@/components/motion/MagneticButton'

export default function Cta({
  copy = landingCopyVi.cta,
}: Readonly<{ copy?: LandingCopy['cta'] }>) {
  return (
    <section className="section">
      <div className="wrap">
        <div className="cta reveal">
          <div className="cta-orb o1" aria-hidden="true"></div>
          <div className="cta-orb o2" aria-hidden="true"></div>
          <h2>{copy.title}</h2>
          <p>{copy.text}</p>
          <MagneticButton>
            <Link href="/assessment/anonymous" className="btn btn-primary" data-cursor="action">{copy.start}</Link>
          </MagneticButton>
        </div>
      </div>
    </section>
  )
}
