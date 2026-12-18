'use client'

import 'maplibre-gl/dist/maplibre-gl.css'

import * as maplibregl from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'

import { calmStyle } from './map-style'

export type MapPlace = {
  id: string
  name: string
  latitude: number
  longitude: number
  detail: string | null
  phone: string
}

type Point = { latitude: number; longitude: number }

// lucide hand-heart (ISC), the same mark as the app's help button; static markup.
const PIN_ICON =
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 14h2a2 2 0 0 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 16"/><path d="m14.45 13.39 5.05-4.694C20.196 8 21 6.85 21 5.75a2.75 2.75 0 0 0-4.797-1.837.276.276 0 0 1-.406 0A2.75 2.75 0 0 0 11 5.75c0 1.2.802 2.248 1.5 2.946L16 11.95"/><path d="m2 15 6 6"/><path d="m7 20 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a1 1 0 0 0-2.75-2.91"/></svg>'

// The pair is rounded to ~1 km, so draw an area, not a precise dot.
const AREA_KM = 1.1
function areaAround({ latitude, longitude }: Point): GeoJSON.Feature {
  const dLat = AREA_KM / 111.32
  const dLng = AREA_KM / (111.32 * Math.cos((latitude * Math.PI) / 180))
  const ring = Array.from({ length: 49 }, (_, i) => {
    const a = (i / 48) * 2 * Math.PI
    return [longitude + dLng * Math.cos(a), latitude + dLat * Math.sin(a)]
  })
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [ring] },
  }
}

const STYLE = 'https://tiles.goong.io/assets/goong_map_web.json?api_key='

// maplibre builds its worker URL at runtime, which the bundler cannot follow.
maplibregl.setWorkerUrl(
  new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href,
)
// Keep the shared workers alive: closing one map (or StrictMode's double
// mount) would otherwise tear them down under the next map, which then never loads.
maplibregl.prewarm()

// maplibre ships English control text; the page is Vietnamese only (ADR 0054).
const LOCALE = {
  'NavigationControl.ZoomIn': 'Phóng to',
  'NavigationControl.ZoomOut': 'Thu nhỏ',
  'AttributionControl.ToggleAttribution': 'Nguồn bản đồ',
  'Popup.Close': 'Đóng',
  'CooperativeGesturesHandler.WindowsHelpText':
    'Giữ Ctrl và cuộn chuột để phóng to bản đồ',
  'CooperativeGesturesHandler.MacHelpText':
    'Giữ ⌘ và cuộn chuột để phóng to bản đồ',
  'CooperativeGesturesHandler.MobileHelpText':
    'Dùng hai ngón tay để di chuyển bản đồ',
}

function popupContent(place: MapPlace) {
  const root = document.createElement('div')
  root.className = 'sd-popup'
  const name = document.createElement('strong')
  name.textContent = place.name
  root.append(name)
  if (place.detail) {
    const detail = document.createElement('div')
    detail.className = 'sd-popup-detail'
    detail.textContent = place.detail
    root.append(detail)
  }
  const call = document.createElement('a')
  call.href = `tel:${place.phone.replace(/\s+/g, '')}`
  call.textContent = `Gọi ${place.phone}`
  root.append(call)
  return root
}

export default function SafetyDirectoryMap({
  tileKey,
  places,
  user,
  activeId,
  onActivate,
}: {
  tileKey: string
  places: MapPlace[]
  user: Point | null
  activeId: string | null
  onActivate: (id: string) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const pins = useRef(new Map<string, HTMLButtonElement>())
  const activate = useRef(onActivate)
  const styled = useRef(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>(
    'loading',
  )

  useEffect(() => {
    activate.current = onActivate
  }, [onActivate])

  useEffect(() => {
    if (!container.current) return
    let instance: maplibregl.Map
    try {
      instance = new maplibregl.Map({
        container: container.current,
        center: [108.2, 16.05],
        zoom: 5,
        // Bottom-left: the floating help button covers the bottom-right corner.
        attributionControl: false,
        cooperativeGestures: true,
        locale: LOCALE,
      })
    } catch {
      // No WebGL: the list below still has everything.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- known only after trying
      setStatus('failed')
      return
    }
    instance.setStyle(STYLE + encodeURIComponent(tileKey), {
      transformStyle: (_previous, next) => calmStyle(next),
    })
    instance.on('style.load', () => {
      styled.current = true
    })
    instance.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      'top-right',
    )
    instance.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      'bottom-left',
    )
    let loaded = false
    instance.on('load', () => {
      loaded = true
      setStatus('ready')
    })
    // Slow tiles must not hold the whole map back; show what has arrived.
    const slow = window.setTimeout(() => {
      if (loaded) return
      loaded = true
      setStatus('ready')
    }, 12_000)
    // Only a style or key failure is fatal; a missing tile, glyph or icon is not.
    instance.on('error', (event) => {
      if (loaded || 'sourceId' in event || 'tile' in event) return
      if (instance.isStyleLoaded()) return
      loaded = true
      setStatus('failed')
    })
    map.current = instance
    return () => {
      window.clearTimeout(slow)
      instance.remove()
      map.current = null
      styled.current = false
    }
  }, [tileKey])

  const placesKey = places
    .map((p) => `${p.id}:${p.latitude},${p.longitude}`)
    .join('|')
  const userKey = user ? `${user.latitude},${user.longitude}` : ''

  useEffect(() => {
    const instance = map.current
    if (!instance) return
    const markers: maplibregl.Marker[] = []
    pins.current.clear()

    const drawArea = () => {
      const data = user
        ? areaAround(user)
        : ({
            type: 'FeatureCollection',
            features: [],
          } as GeoJSON.FeatureCollection)
      const source = instance.getSource<maplibregl.GeoJSONSource>('sd-me-area')
      if (source) return void source.setData(data)
      instance.addSource('sd-me-area', { type: 'geojson', data })
      instance.addLayer({
        id: 'sd-me-area',
        type: 'fill',
        source: 'sd-me-area',
        paint: { 'fill-color': '#2563eb', 'fill-opacity': 0.1 },
      })
      instance.addLayer({
        id: 'sd-me-area-edge',
        type: 'line',
        source: 'sd-me-area',
        paint: {
          'line-color': '#2563eb',
          'line-opacity': 0.35,
          'line-width': 1.5,
        },
      })
    }
    if (styled.current) drawArea()
    else instance.once('style.load', drawArea)

    if (user) {
      const me = document.createElement('div')
      me.className = 'sd-me'
      me.setAttribute('role', 'img')
      me.setAttribute('aria-label', 'Vị trí gần đúng của bạn')
      markers.push(
        new maplibregl.Marker({ element: me })
          .setLngLat([user.longitude, user.latitude])
          .addTo(instance),
      )
    }

    places.forEach((place, index) => {
      const pin = document.createElement('button')
      pin.type = 'button'
      pin.className = 'sd-pin'
      pin.innerHTML = `<span class="sd-pin-head">${PIN_ICON}</span>`
      pin.style.setProperty('--i', String(index))
      pin.setAttribute(
        'aria-label',
        [place.name, place.detail].filter(Boolean).join(', '),
      )
      pin.addEventListener('click', () => {
        activate.current(place.id)
        // Centre the pin so its popup fits a narrow map instead of spilling off the edge.
        const still = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        ).matches
        instance.easeTo({
          center: [place.longitude, place.latitude],
          // Pin sits below centre so the popup above it has room.
          offset: [0, 90],
          duration: still ? 0 : 240,
        })
      })
      pins.current.set(place.id, pin)
      markers.push(
        new maplibregl.Marker({ element: pin, anchor: 'bottom' })
          .setLngLat([place.longitude, place.latitude])
          .setPopup(
            new maplibregl.Popup({
              anchor: 'bottom',
              offset: 52,
              maxWidth: 'min(260px, calc(100vw - 80px))',
            }).setDOMContent(popupContent(place)),
          )
          .addTo(instance),
      )
    })

    const points: [number, number][] = places.map((p) => [
      p.longitude,
      p.latitude,
    ])
    if (user) points.push([user.longitude, user.latitude])
    if (points.length === 1) {
      instance.jumpTo({ center: points[0], zoom: 14 })
    } else if (points.length > 1) {
      const bounds = new maplibregl.LngLatBounds(points[0], points[0])
      points.forEach((point) => bounds.extend(point))
      instance.fitBounds(bounds, { padding: 56, maxZoom: 15, duration: 0 })
    }
    return () => {
      instance.off('style.load', drawArea)
      markers.forEach((marker) => marker.remove())
    }
    // The keys stand for places/user, which are rebuilt on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placesKey, userKey])

  useEffect(() => {
    pins.current.forEach((pin, id) => {
      if (id === activeId) pin.dataset.active = 'true'
      else delete pin.dataset.active
    })
  }, [activeId, placesKey])

  return (
    <div className="sd-map" data-status={status}>
      <div
        ref={container}
        className="sd-map-canvas"
        role={status === 'ready' ? 'region' : undefined}
        aria-hidden={status === 'ready' ? undefined : true}
        // Pins exist before the map shows; keep them out of the tab order until then.
        inert={status !== 'ready'}
        aria-label="Bản đồ nơi hỗ trợ. Danh sách nơi hỗ trợ có đầy đủ thông tin."
      />
      {status === 'loading' && (
        <p className="sd-map-note" role="status">
          Đang tải bản đồ…
        </p>
      )}
      {status === 'failed' && (
        <p className="sd-map-note" role="status">
          Không tải được bản đồ. Danh sách bên dưới vẫn đầy đủ.
        </p>
      )}
    </div>
  )
}
