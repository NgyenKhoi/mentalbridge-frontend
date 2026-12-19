/* global jest */
// The Rive runtime is a Nitro native module and is not available in Jest. This stub keeps the API shape the Mầm
// character uses: a view that records its props, a file/instance that load at once, and a view model whose
// properties remember what the host writes. A test overrides `useRiveFile` or `useViewModelInstance` to fail a load,
// and reads `__lastView` / `__properties` to drive the asset (its own behaviour writes, a changed property).
const React = require('react')
const { View } = require('react-native')

const properties = {}

const property = (path, initial) => {
  properties[path] ??= (() => {
    const listeners = new Set()
    const prop = {
      value: initial,
      set: jest.fn((next) => {
        prop.value = next
        listeners.forEach((listener) => listener(next))
      }),
      getValueAsync: jest.fn(async () => prop.value),
      addListener: jest.fn((listener) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      }),
      trigger: jest.fn(),
      /** The asset writes the property itself, like a one-shot returning to idle. */
      emit: (next) => {
        prop.value = next
        listeners.forEach((listener) => listener(next))
      },
    }
    return prop
  })()
  return properties[path]
}

const PROPERTIES = [
  { name: 'behaviorState', type: 'enum', initial: 'idle' },
  { name: 'attentionDirection', type: 'number', initial: 0 },
  { name: 'celebrationTier', type: 'enum', initial: 'none' },
  { name: 'playOnce', type: 'trigger' },
  { name: 'returnToDock', type: 'trigger' },
  { name: 'reducedMotion', type: 'boolean', initial: false },
  { name: 'isVisible', type: 'boolean', initial: true },
]

const instance = {
  getPropertiesAsync: jest.fn(async () =>
    PROPERTIES.map(({ name, type }) => ({ name, type })),
  ),
  enumProperty: (path) =>
    property(path, PROPERTIES.find((p) => p.name === path)?.initial),
  numberProperty: (path) => property(path, 0),
  booleanProperty: (path) =>
    property(path, PROPERTIES.find((p) => p.name === path)?.initial),
  triggerProperty: (path) => property(path),
}

const state = { view: null }

module.exports = {
  __esModule: true,
  Fit: { Contain: 1 },
  Alignment: { Center: 4 },
  RiveView: jest.fn((props) => {
    state.view = props
    return React.createElement(View, { testID: 'mam-rive-view' })
  }),
  useRiveFile: jest.fn(() => ({ riveFile: {}, isLoading: false, error: null })),
  useViewModelInstance: jest.fn(() => ({
    instance,
    isLoading: false,
    error: null,
  })),
  __instance: instance,
  __properties: properties,
  __lastView: () => state.view,
  __reset: () => {
    Object.keys(properties).forEach((key) => delete properties[key])
    state.view = null
  },
}
