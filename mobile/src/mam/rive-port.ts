import type { ViewModelInstance } from '@rive-app/react-native'

import type { MAM_VIEW_MODEL } from './core/mam-contract'
import { MamContractError, type MamViewModelPort } from './core/mam-controls'

const KINDS: Record<
  (typeof MAM_VIEW_MODEL)[keyof typeof MAM_VIEW_MODEL],
  string
> = {
  behaviorState: 'enum',
  attentionDirection: 'number',
  celebrationTier: 'enum',
  playOnce: 'trigger',
  returnToDock: 'trigger',
  reducedMotion: 'boolean',
  isVisible: 'boolean',
}

/**
 * The Rive runtime does not check a property path until it is used, so the contract is checked once up front: every
 * frozen property must exist with its kind, else the asset is not Mầm's (the host then shows the dizzy fallback).
 */
export async function assertMamViewModel(instance: ViewModelInstance) {
  const found = await instance.getPropertiesAsync()
  for (const [name, kind] of Object.entries(KINDS))
    if (
      !found.some(
        (property) => property.name === name && property.type === kind,
      )
    )
      throw new MamContractError(name)
}

interface Prop<T> {
  value: T
  set(next: T): void
  getValueAsync(): Promise<T>
  addListener(onChanged: (value: T) => void): () => void
}

/**
 * Adapts a Rive view model instance to the synchronous port `createMamControls` expects. The runtime reads
 * asynchronously, so each property keeps a shadow: the host's own writes land in it at once, and the asset's own
 * writes (a one-shot returning to `idle`) arrive through the property listener.
 */
export function createRivePort(instance: ViewModelInstance) {
  const removers: (() => void)[] = []
  const shadow = <T>(property: Prop<T> | undefined, fallback: T) => {
    if (!property) return null
    let current = fallback
    let written = false
    const changed = new Set<() => void>()
    // A host write that happens before the first read lands must not be overwritten by it.
    void property
      .getValueAsync()
      .then((value) => {
        if (!written) current = value
      })
      .catch(() => undefined)
    removers.push(
      property.addListener((value) => {
        current = value
        changed.forEach((listener) => listener())
      }),
    )
    return {
      get value() {
        return current
      },
      set value(next: T) {
        written = true
        current = next
        property.set(next)
      },
      on: (listener: () => void) => void changed.add(listener),
      off: (listener?: () => void) =>
        void (listener ? changed.delete(listener) : changed.clear()),
    }
  }
  const trigger = (path: string) => {
    const property = instance.triggerProperty(path)
    return property ? { trigger: () => property.trigger() } : null
  }
  const port: MamViewModelPort = {
    enum: (path) => shadow(instance.enumProperty(path), ''),
    number: (path) => shadow(instance.numberProperty(path), 0),
    boolean: (path) => shadow(instance.booleanProperty(path), false),
    trigger,
  }
  return {
    port,
    dispose() {
      removers.splice(0).forEach((remove) => remove())
    },
  }
}
