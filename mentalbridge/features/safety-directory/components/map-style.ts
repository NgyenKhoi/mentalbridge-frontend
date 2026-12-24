import type { LayerSpecification, StyleSpecification } from 'maplibre-gl'

// The app's sage/cream palette (globals.css), so the map reads as MentalBridge, not a road atlas.
const C = {
  land: '#f1f4eb', // --bg
  green: '#dde7d3',
  forest: '#d2dfc8',
  built: '#eaeee3',
  building: '#e1e6da',
  hospital: '#f5e6c6', // --amber-soft: hospitals are what this map is about
  water: '#c6dad6',
  road: '#ffffff',
  roadCase: '#d9dfd2',
  boundary: '#9aa595',
  ink: '#1b2a22', // --ink
  inkSoft: '#52604f', // --ink-soft
  island: '#1e4a43', // --teal-deep
}

// Icons and shields that compete with the facility pins.
const HIDDEN = new Set([
  'point_map',
  'trees',
  'mountain',
  'rail_station',
  'roadshields',
])

function fillColor(layer: LayerSpecification & { type: 'fill' }) {
  const source = layer['source-layer']
  if (layer.id === 'landuse-hospital') return C.hospital
  if (source === 'ocean' || source === 'riversandlakes') return C.water
  if (source === 'forest') return C.forest
  if (source === 'landcover_natural' || layer.id.includes('park'))
    return C.green
  if (source === 'VN_Building') return C.building
  return C.built
}

function hide<T extends LayerSpecification>(layer: T): T {
  return { ...layer, layout: { ...layer.layout, visibility: 'none' } }
}

/**
 * Recolours Goong's web style. Boundaries and island/archipelago labels
 * (Hoàng Sa, Trường Sa) always stay visible: they are why Goong was chosen (ADR 0056).
 */
export function calmStyle(style: StyleSpecification): StyleSpecification {
  const layers = style.layers.map((layer): LayerSpecification => {
    const source = 'source-layer' in layer ? layer['source-layer'] : undefined
    switch (layer.type) {
      case 'background':
        return { ...layer, paint: { 'background-color': C.land } }
      case 'fill': {
        if (layer.id === 'water-shadow') return hide(layer)
        const paint = { ...layer.paint, 'fill-color': fillColor(layer) }
        delete paint['fill-pattern']
        delete paint['fill-outline-color']
        return { ...layer, paint }
      }
      case 'fill-extrusion':
        return hide(layer)
      case 'line':
        if (source === 'boundary')
          return {
            ...layer,
            paint: { ...layer.paint, 'line-color': C.boundary },
          }
        if (source === 'streets')
          return {
            ...layer,
            paint: {
              ...layer.paint,
              'line-color': layer.id.includes('case') ? C.roadCase : C.road,
            },
          }
        return hide(layer)
      case 'symbol':
        if (source && HIDDEN.has(source)) return hide(layer)
        // One-way arrows are drawn from the streets layer itself.
        if (source === 'streets') return hide(layer)
        return {
          ...layer,
          paint: {
            ...layer.paint,
            'text-color':
              source === 'island'
                ? C.island
                : source === 'streets_label'
                  ? C.inkSoft
                  : C.ink,
            'text-halo-color': C.land,
            'text-halo-width': 1.4,
          },
        }
      default:
        return layer
    }
  })
  return { ...style, layers }
}
