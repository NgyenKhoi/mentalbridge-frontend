'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { landingCopyVi, type LandingCopy } from '@/components/landing-copy/vi'
import MagneticButton from '@/components/motion/MagneticButton'
import { resolveCurrentWorkspace } from '@/features/auth/api/browser-auth'
import type { Workspace } from '@/features/auth/model/workspace'

function workspaceActionLabel(
  workspace: Workspace,
  copy: LandingCopy['header'],
) {
  if (workspace.role === 'ADMIN') return copy.adminWorkspace
  if (workspace.role === 'SPECIALIST') return copy.specialistWorkspace
  return copy.userWorkspace
}

export default function Header({
  hasSessionHint = false,
  copy = landingCopyVi.header,
  languageSwitch,
}: Readonly<{
  hasSessionHint?: boolean
  copy?: LandingCopy['header']
  languageSwitch?: { label: string; href: string; hrefLang: string }
}>) {
  const headerRef = useRef<HTMLElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [sessionChecked, setSessionChecked] = useState(!hasSessionHint)

  useEffect(() => {
    if (!hasSessionHint) return
    let active = true

    resolveCurrentWorkspace()
      .then((session) => {
        if (active) setWorkspace(session.workspace)
      })
      .catch(() => {
        if (active) setWorkspace(null)
      })
      .finally(() => {
        if (active) setSessionChecked(true)
      })

    return () => {
      active = false
    }
  }, [hasSessionHint])

  useEffect(() => {
    const header = headerRef.current
    if (!header) return
    const topAnchor = document.getElementById('top')
    if (!topAnchor) return

    const observer = new IntersectionObserver(
      ([entry]) => header.classList.toggle('scrolled', !entry.isIntersecting),
      { rootMargin: '-12px 0px 0px' },
    )

    observer.observe(topAnchor)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    document.body.classList.toggle('menu-open', menuOpen)
    return () => document.body.classList.remove('menu-open')
  }, [menuOpen])

  return (
    <header id="site-header" className="marketing-header" ref={headerRef}>
      <div className="wrap">
        <nav aria-label={copy.navLabel}>
          <a href="#top" className="logo">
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
              <circle cx="32" cy="27" r="3" fill="currentColor" opacity=".55" />
            </svg>
            MentalBridge
          </a>
          <ul className="nav-links">
            <li>
              <Link href="/community">{copy.community}</Link>
            </li>
            <li>
              <a href="#journey">{copy.journey}</a>
            </li>
            <li>
              <a href="#features">{copy.features}</a>
            </li>
            <li>
              <a href="#risk">{copy.risk}</a>
            </li>
            {languageSwitch && (
              <li>
                <a
                  href={languageSwitch.href}
                  hrefLang={languageSwitch.hrefLang}
                  lang={languageSwitch.hrefLang}
                >
                  {languageSwitch.label}
                </a>
              </li>
            )}
          </ul>
          <div className="nav-cta">
            <Link href="/safety-directory" className="btn-ghost">
              {copy.help}
            </Link>
            {workspace ? (
              <MagneticButton>
                <Link
                  href={workspace.path}
                  className="btn btn-primary"
                  data-cursor="action"
                >
                  {workspaceActionLabel(workspace, copy)}
                </Link>
              </MagneticButton>
            ) : sessionChecked ? (
              <>
                <Link href="/login" className="btn-ghost">
                  {copy.login}
                </Link>
                <MagneticButton>
                  <Link
                    href="/register"
                    className="btn btn-primary"
                    data-cursor="action"
                  >
                    {copy.register}
                  </Link>
                </MagneticButton>
              </>
            ) : (
              <span className="btn btn-primary" aria-live="polite">
                {copy.opening}
              </span>
            )}
          </div>
          <button
            className="nav-menu-btn"
            type="button"
            aria-label={menuOpen ? copy.closeMenu : copy.openMenu}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMenuOpen((value) => !value)}
          >
            <span></span>
            <span></span>
            <span></span>
          </button>
        </nav>
        <div
          id="mobile-navigation"
          className={`mobile-navigation ${menuOpen ? 'open' : ''}`}
        >
          <Link href="/community" onClick={() => setMenuOpen(false)}>
            {copy.community}
          </Link>
          <a href="#journey" onClick={() => setMenuOpen(false)}>
            {copy.journey}
          </a>
          <a href="#features" onClick={() => setMenuOpen(false)}>
            {copy.features}
          </a>
          <a href="#risk" onClick={() => setMenuOpen(false)}>
            {copy.risk}
          </a>
          {languageSwitch && (
            <a
              href={languageSwitch.href}
              hrefLang={languageSwitch.hrefLang}
              lang={languageSwitch.hrefLang}
            >
              {languageSwitch.label}
            </a>
          )}
          <div className="mobile-nav-actions">
            <Link
              href="/safety-directory"
              className="btn btn-outline"
              onClick={() => setMenuOpen(false)}
            >
              {copy.help}
            </Link>
            {workspace ? (
              <Link
                href={workspace.path}
                className="btn btn-primary"
                onClick={() => setMenuOpen(false)}
              >
                {workspaceActionLabel(workspace, copy)}
              </Link>
            ) : sessionChecked ? (
              <>
                <Link
                  href="/login"
                  className="btn btn-outline"
                  onClick={() => setMenuOpen(false)}
                >
                  {copy.login}
                </Link>
                <Link
                  href="/register"
                  className="btn btn-primary"
                  onClick={() => setMenuOpen(false)}
                >
                  {copy.register}
                </Link>
              </>
            ) : (
              <span className="btn btn-primary" aria-live="polite">
                {copy.opening}
              </span>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
