// A press inside a MamCard that has no long-press of its own asks Mầm about the card: a card's links and buttons
// fill most of it, and a long-press on one must summon her rather than fall through to the tap (RN's default).
import { createContext } from 'react'

export const MAM_LONG_PRESS_MS = 500

export const MamCardSummon = createContext<(() => void) | null>(null)
