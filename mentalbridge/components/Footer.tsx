import Link from 'next/link'

import { landingCopyVi, type LandingCopy } from '@/components/landing-copy/vi'

export default function Footer({
  copy = landingCopyVi.footer,
  storyHref = '/#journey',
}: Readonly<{ copy?: LandingCopy['footer']; storyHref?: string }>) {
  return (
    <footer className="marketing-footer">
      <div className="wrap">
        <div className="footer-top">
          <div>
            <div className="footer-logo">
              <svg
                className="mark"
                viewBox="0 0 40 40"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M4 26C10 14 30 14 36 26"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <circle cx="8" cy="27" r="3" fill="currentColor" />
                <circle
                  cx="32"
                  cy="27"
                  r="3"
                  fill="currentColor"
                  opacity=".55"
                />
              </svg>
              MentalBridge
            </div>
            <p>{copy.tagline}</p>
          </div>
          <div className="footer-col">
            <h4>{copy.product}</h4>
            <ul>
              <li>
                <Link href="/assessments">{copy.screening}</Link>
              </li>
              <li>
                <Link href="/journal">{copy.journal}</Link>
              </li>
              <li>
                <Link href="/specialists">{copy.specialists}</Link>
              </li>
              <li>
                <Link href="/resources">{copy.selfCare}</Link>
              </li>
            </ul>
          </div>
          <div className="footer-col">
            <h4>{copy.about}</h4>
            <ul>
              <li>
                <Link href={storyHref}>{copy.story}</Link>
              </li>
              <li>
                <Link href="/specialists">{copy.team}</Link>
              </li>
              <li>
                <Link href="/privacy">{copy.security}</Link>
              </li>
              <li>
                <Link href="/resources">{copy.supportResources}</Link>
              </li>
            </ul>
          </div>
          <div className="footer-col">
            <h4>{copy.important}</h4>
            <ul>
              <li>
                <Link href="/terms">{copy.scope}</Link>
              </li>
              <li>
                <Link href="/privacy">{copy.privacy}</Link>
              </li>
            </ul>
          </div>
          <div className="footer-col">
            <h4>{copy.contact}</h4>
            <ul>
              <li>
                <a href="mailto:hello@mentalbridge.online">
                  hello@mentalbridge.online
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>{copy.disclaimer}</span>
          <span>{copy.status}</span>
        </div>
      </div>
    </footer>
  )
}
