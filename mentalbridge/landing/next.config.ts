import path from 'node:path'
import type { NextConfig } from 'next'

// Static landing for mentalbridge.online: reuses the app's landing components, no server.
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  devIndicators: false,
  images: { unoptimized: true },
  turbopack: {
    root: path.resolve(process.cwd(), '..'),
  },
}

export default nextConfig
