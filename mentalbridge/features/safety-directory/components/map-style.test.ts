import type { StyleSpecification } from 'maplibre-gl'
import { describe, expect, it } from 'vitest'

import { calmStyle } from './map-style'

const src = { source: 'goong' }
const style = {
  version: 8,
  sources: {},
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': '#fff' },
    },
    {
      id: 'water',
      type: 'fill',
      ...src,
      'source-layer': 'riversandlakes',
      paint: { 'fill-color': '#0af' },
    },
    {
      id: 'landuse-hospital',
      type: 'fill',
      ...src,
      'source-layer': 'landuser',
      paint: { 'fill-pattern': 'x' },
    },
    {
      id: 'building',
      type: 'fill-extrusion',
      ...src,
      'source-layer': 'VN_Building',
      paint: {},
    },
    {
      id: 'road-primary-case',
      type: 'line',
      ...src,
      'source-layer': 'streets',
      paint: {},
    },
    {
      id: 'boundary-land-type-0',
      type: 'line',
      ...src,
      'source-layer': 'boundary',
      paint: {},
    },
    {
      id: 'poi-scalerank-2',
      type: 'symbol',
      ...src,
      'source-layer': 'point_map',
      layout: {},
    },
    {
      id: 'place-archipelago',
      type: 'symbol',
      ...src,
      'source-layer': 'island',
      layout: {},
      paint: {},
    },
  ],
} as unknown as StyleSpecification

describe('calmStyle', () => {
  const layers = Object.fromEntries(
    calmStyle(style).layers.map((layer) => [layer.id, layer]),
  ) as Record<
    string,
    { layout?: Record<string, unknown>; paint?: Record<string, unknown> }
  >

  it('keeps boundaries and archipelago labels visible', () => {
    expect(layers['boundary-land-type-0'].layout?.visibility).toBeUndefined()
    expect(layers['place-archipelago'].layout?.visibility).toBeUndefined()
    expect(layers['place-archipelago'].paint?.['text-color']).toBe('#1e4a43')
  })

  it('hides competing icons and 3D buildings, and recolours land, water and hospitals', () => {
    expect(layers['poi-scalerank-2'].layout?.visibility).toBe('none')
    expect(layers.building.layout?.visibility).toBe('none')
    expect(layers.background.paint?.['background-color']).toBe('#f1f4eb')
    expect(layers.water.paint?.['fill-color']).toBe('#c6dad6')
    expect(layers['landuse-hospital'].paint).toEqual({
      'fill-color': '#f5e6c6',
    })
    expect(layers['road-primary-case'].paint?.['line-color']).toBe('#d9dfd2')
  })
})
