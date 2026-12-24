import { createContext, useContext } from 'react'

/** True while the first-run tour owns the screen: Mầm's welcome flight waits until it ends. */
export const TourActiveContext = createContext(false)
export const useTourActive = () => useContext(TourActiveContext)
