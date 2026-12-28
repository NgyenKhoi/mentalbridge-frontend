'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { landingCopyVi, type LandingCopy } from '@/components/landing-copy/vi'
import ScreeningIllustration from '@/components/ScreeningIllustration'

export default function Features({
  copy = landingCopyVi.features,
}: Readonly<{ copy?: LandingCopy['features'] }>) {
  const [hovered, setHovered] = useState<number | null>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()
  // Hover is the only desktop selection state; leaving a row returns to the
  // first item instead of keeping a previously clicked item selected.
  const selectedIndex = hovered ?? 0
  const selected = copy.services[selectedIndex]

  // Do not keep a decorative preview video decoding while it is off-screen.
  useEffect(() => {
    const preview = previewRef.current
    const video = preview?.querySelector<HTMLVideoElement>(
      `[data-service-scene="${selected.number}"] .service-preview-video`,
    )
    if (!preview || !video || typeof IntersectionObserver === 'undefined')
      return
    if (reduceMotion !== false) {
      video.pause()
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          void video.play().catch(() => undefined)
        } else {
          video.pause()
        }
      },
      { threshold: 0.08 },
    )
    observer.observe(preview)

    return () => observer.disconnect()
  }, [reduceMotion, selected.number])

  const selectedImage =
    selected.number === '01' ? '/images/emotional-journal.png' : undefined
  const selectedIllustration = selected.number === '02'

  return (
    <section className="section services-interactive" id="features">
      <div className="wrap">
        <div className="section-head reveal">
          <div className="eyebrow">{copy.eyebrow}</div>
          <h2>{copy.title}</h2>
        </div>

        <div className="services-stage">
          <div
            className="services-list"
            aria-label={copy.listLabel}
            onPointerLeave={() => setHovered(null)}
          >
            {copy.services.map((service, index) => (
              <button
                className={`service-row${selectedIndex === index ? ' is-active' : ''}${hovered === index ? ' is-hovered' : ''}`}
                key={service.number}
                type="button"
                aria-pressed={selectedIndex === index}
                onPointerEnter={(event) => {
                  if (event.pointerType !== 'touch') setHovered(index)
                }}
                onFocus={() => setHovered(index)}
                onBlur={() => setHovered(null)}
                onClick={() => setHovered(index)}
              >
                <span className="service-number">{service.number}</span>
                <span className="service-row-copy">
                  <strong>{service.title}</strong>
                  <span>{service.description}</span>
                </span>
                <span className="service-arrow" aria-hidden="true">
                  ↗
                </span>
              </button>
            ))}
          </div>

          <div
            className={`service-preview${selectedIllustration ? ' service-preview--screening' : ''}`}
            ref={previewRef}
            aria-live="polite"
          >
            <AnimatePresence initial={false} mode="sync">
              <motion.div
                className="service-preview-scene"
                data-service-scene={selected.number}
                key={selected.number}
                initial={{ opacity: 0, scale: 1.025 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.985 }}
                transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
              >
                {selectedImage ? (
                  <Image
                    className="service-preview-image"
                    src={selectedImage}
                    alt={copy.journalImageAlt}
                    fill
                    sizes="(max-width: 900px) 100vw, 42vw"
                    priority={selectedIndex === 0}
                  />
                ) : selectedIllustration ? (
                  <ScreeningIllustration
                    className="service-preview-illustration"
                    copy={copy.screening}
                  />
                ) : (
                  <video
                    className="service-preview-video"
                    src="/videos/openhero/cloud-forest-sanctuaries.mp4"
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    aria-hidden="true"
                  />
                )}
                <div className="service-preview-shade" aria-hidden="true" />
                <div className="service-preview-index" aria-hidden="true">
                  {selected.number}
                </div>
                <div className="service-preview-copy">
                  <span>{selected.title}</span>
                  <h3>{selected.note}</h3>
                  <p>{selected.description}</p>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  )
}
