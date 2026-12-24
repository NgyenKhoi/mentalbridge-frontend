import { act, render } from '@testing-library/react-native'
import { createRef } from 'react'

import {
  MamFlightFx,
  type MamFlightFxHandle,
  type MamPlaneValues,
} from './MamAirplane'

const value = (initial: number) => ({ value: initial, set: jest.fn() })
const values = {
  planeX: value(0),
  planeY: value(0),
  planeRotate: value(0),
  planeDir: value(1),
  planeSquash: value(1),
  planeGroundBlob: value(0),
  planeOpacity: value(1),
} as unknown as MamPlaneValues

describe('welcome plane cloud trail', () => {
  it('gives every puff its own key when several are dropped in one frame', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const ref = createRef<MamFlightFxHandle>()
    await render(<MamFlightFx ref={ref} size={76} values={values} />)
    await act(async () => {
      ref.current?.emit(10, 10, 1)
      ref.current?.emit(20, 10, 1)
      ref.current?.emit(30, 10, 1)
    })
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })
})
