import { render } from '@testing-library/react-native'
import { useEffect, useRef } from 'react'
import { View } from 'react-native'

import {
  MamYieldIgnore,
  mamActionHit,
  mamBodyRect,
  mamHitKey,
  mamRectsOverlap,
  registeredMamActionCount,
  subscribeMamActions,
  useMamPageAction,
} from './mam-yield'
import { Pressable } from './Pressable'

const screen = { width: 400, height: 800 }

function Action({ at }: Readonly<{ at: [number, number, number, number] }>) {
  const boxRef = useRef<View>(null)
  useMamPageAction(boxRef)
  // The test renderer has no layout: the box answers with the rectangle the test gives it.
  useEffect(() => {
    const node = boxRef.current
    if (node) node.measureInWindow = (cb: (...n: number[]) => void) => cb(...at)
  }, [at])
  return <View ref={boxRef} />
}

describe('yield registry', () => {
  it('finds a registered control under her box, and ignores one far away', async () => {
    await render(
      <>
        <Action at={[10, 700, 100, 40]} />
        <Action at={[200, 100, 100, 40]} />
      </>,
    )
    expect(
      await mamActionHit({ x: 0, y: 690, width: 76, height: 76 }, screen),
    ).toEqual({ x: 10, y: 700, width: 100, height: 40 })
    expect(
      await mamActionHit({ x: 0, y: 400, width: 76, height: 76 }, screen),
    ).toBeNull()
  })

  it('ignores a control with no size, one off screen, and her own subtree', async () => {
    const view = await render(
      <>
        <Action at={[0, 700, 0, 0]} />
        <Action at={[500, 700, 100, 40]} />
        <MamYieldIgnore.Provider value>
          <Action at={[10, 700, 100, 40]} />
        </MamYieldIgnore.Provider>
      </>,
    )
    expect(registeredMamActionCount()).toBe(2)
    expect(
      await mamActionHit({ x: 0, y: 690, width: 76, height: 76 }, screen),
    ).toBeNull()
    await view.unmount()
    expect(registeredMamActionCount()).toBe(0)
  })

  it('hits her drawn body, not the empty margin of her box', async () => {
    await render(<Action at={[0, 690, 100, 6]} />)
    const box = { x: 0, y: 690, width: 76, height: 76 }
    // A control grazing the top margin of the box is not under her.
    expect(await mamActionHit(box, screen)).not.toBeNull()
    expect(await mamActionHit(mamBodyRect(box), screen)).toBeNull()
    expect(mamBodyRect(box).y).toBeGreaterThan(box.y)
  })

  it('keys a control by where it sits, so a row sliding past is never at rest', () => {
    const row = { x: 33.2, y: 770.4, width: 292.5, height: 44.2 }
    expect(mamHitKey(row)).toBe(mamHitKey({ ...row, x: 33.4, y: 770.2 }))
    expect(mamHitKey(row)).not.toBe(mamHitKey({ ...row, y: 780 }))
    expect(mamHitKey(null)).toBeNull()
  })

  it('tells the host when a control mounts or goes, so it looks then and not on a beat', async () => {
    const heard = jest.fn()
    const stop = subscribeMamActions(heard)
    const view = await render(<Action at={[10, 700, 100, 40]} />)
    expect(heard).toHaveBeenCalledTimes(1)
    await view.unmount()
    expect(heard).toHaveBeenCalledTimes(2)
    stop()
  })

  it('registers a house Pressable only when it does something', async () => {
    const view = await render(
      <>
        <Pressable onPress={() => undefined} />
        <Pressable />
        <Pressable disabled onPress={() => undefined} />
        <Pressable accessible={false} onPress={() => undefined} />
      </>,
    )
    expect(registeredMamActionCount()).toBe(1)
    await view.unmount()
    expect(registeredMamActionCount()).toBe(0)
  })

  it('overlaps only when the boxes share area', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 }
    expect(mamRectsOverlap(a, { x: 9, y: 9, width: 5, height: 5 })).toBe(true)
    expect(mamRectsOverlap(a, { x: 10, y: 0, width: 5, height: 5 })).toBe(false)
  })
})
