import type { Metadata } from 'next'

export function landingMetadata(title: string, description: string): Metadata {
  return {
    metadataBase: new URL('https://mentalbridge.online'),
    title,
    description,
    alternates: { languages: { en: '/', vi: '/vi/' } },
  }
}
