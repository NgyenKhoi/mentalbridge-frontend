import BarrierIllustration from '@/components/BarrierIllustration'
import { landingCopyVi, type LandingCopy } from '@/components/landing-copy/vi'
import TiltCard from '@/components/motion/TiltCard'

export default function Barriers({
  copy = landingCopyVi.barriers,
}: Readonly<{ copy?: LandingCopy['barriers'] }>) {
  return (
    <section className="section">
      <div className="wrap">
        <div className="section-head reveal">
          <div className="eyebrow">{copy.eyebrow}</div>
          <h2>{copy.title}</h2>
          <p>{copy.intro}</p>
        </div>
        <div className="barrier-grid">
          <TiltCard wrapperClassName="motion-tilt-shell barrier-tilt barrier-tilt--primary reveal reveal-d1" dataGroup="barrier" className="barrier-card">
            <BarrierIllustration variant="mind" />
            <span className="barrier-num">{copy.mind.tag}</span>
            <h3>{copy.mind.title}</h3>
            <p>{copy.mind.text}</p>
          </TiltCard>
          <TiltCard wrapperClassName="motion-tilt-shell barrier-tilt reveal reveal-d2" dataGroup="barrier" className="barrier-card">
            <BarrierIllustration variant="awareness" />
            <span className="barrier-num">{copy.awareness.tag}</span>
            <h3>{copy.awareness.title}</h3>
            <p>{copy.awareness.text}</p>
          </TiltCard>
          <TiltCard wrapperClassName="motion-tilt-shell barrier-tilt reveal reveal-d3" dataGroup="barrier" className="barrier-card">
            <BarrierIllustration variant="access" />
            <span className="barrier-num">{copy.access.tag}</span>
            <h3>{copy.access.title}</h3>
            <p>{copy.access.text}</p>
          </TiltCard>
        </div>
      </div>
    </section>
  )
}
