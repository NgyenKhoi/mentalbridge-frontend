import Link from 'next/link'

import { landingCopyVi, type LandingCopy } from '@/components/landing-copy/vi'
import { MamCharacter } from '@/features/mam/MamCharacter'

export default function Journey({
  copy = landingCopyVi.journey,
}: Readonly<{ copy?: LandingCopy['journey'] }>) {
  return (
    <section className="section" id="journey">
      <div className="wrap">
        <div className="journey reveal">
          <div className="journey-bg-glow"></div>
          <div className="journey-inner">
            <div className="journey-intro">
              <figure className="journey-mam">
                <MamCharacter size={160} />
                <figcaption>{copy.companion}</figcaption>
              </figure>
              <div className="section-head" style={{ marginBottom: '12px' }}>
                <div className="eyebrow">{copy.eyebrow}</div>
                <h2>{copy.title}</h2>
                <p>{copy.intro}</p>
                <Link
                  href="/assessment/anonymous"
                  className="btn btn-primary journey-cta"
                >
                  {copy.start}
                </Link>
              </div>
            </div>
            <div className="journey-path" id="journeyPath">
              <svg
                className="journey-arc"
                viewBox="0 0 1000 70"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M0,60 C 250,-10 750,-10 1000,60"
                  stroke="rgba(255,255,255,.16)"
                  strokeWidth="2"
                  fill="none"
                  strokeDasharray="6 10"
                />
              </svg>
              <div className="journey-line" aria-hidden="true">
                <div className="journey-line-fill" id="journeyFill"></div>
                <span className="journey-traveler" id="journeyTraveler"></span>
              </div>
              <ol className="journey-steps" role="list">
                {copy.steps.map((step, index) => (
                  <li
                    className="journey-step"
                    data-step={index + 1}
                    key={step.title}
                  >
                    <div className="journey-dot" aria-hidden="true">
                      {index + 1}
                    </div>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
