import { landingCopyVi, type LandingCopy } from '@/components/landing-copy/vi'
import TiltCard from '@/components/motion/TiltCard'

export default function RiskLevels({
  copy = landingCopyVi.riskLevels,
}: Readonly<{ copy?: LandingCopy['riskLevels'] }>) {
  return (
    <section className="section" id="risk">
      <div className="wrap">
        <div className="section-head reveal">
          <div className="eyebrow">{copy.eyebrow}</div>
          <h2>{copy.title}</h2>
        </div>
        <div className="risk-grid">
          <TiltCard
            wrapperClassName="motion-tilt-shell risk-tilt reveal reveal-d1"
            dataGroup="risk"
            className="risk-card low"
          >
            <span className="risk-tag">{copy.score.tag}</span>
            <h3>{copy.score.title}</h3>
            <p>{copy.score.text}</p>
            <ul>
              {copy.score.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </TiltCard>
          <TiltCard
            wrapperClassName="motion-tilt-shell risk-tilt risk-tilt--offset reveal reveal-d2"
            dataGroup="risk"
            className="risk-card mid"
          >
            <span className="risk-tag">{copy.safety.tag}</span>
            <h3>{copy.safety.title}</h3>
            <p>{copy.safety.text}</p>
            <ul>
              {copy.safety.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </TiltCard>
          <TiltCard
            wrapperClassName="motion-tilt-shell risk-tilt reveal reveal-d3"
            dataGroup="risk"
            className="risk-card high"
          >
            <span className="risk-tag">{copy.limits.tag}</span>
            <h3>{copy.limits.title}</h3>
            <p>{copy.limits.text}</p>
            <ul>
              {copy.limits.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </TiltCard>
        </div>
      </div>
    </section>
  )
}
