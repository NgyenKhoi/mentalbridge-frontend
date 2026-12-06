// The look the web shares in MamChoice.module.css: Mầm's small questions (focus goal, lời hẹn) inside a card.
import { StyleSheet } from 'react-native'

import { colors, radii } from '@/theme/tokens'

export const choice = StyleSheet.create({
  block: { gap: 10, marginTop: 8 },
  title: { color: colors.ink, fontSize: 15, fontWeight: '700', lineHeight: 22 },
  group: { gap: 6 },
  groupLabel: { color: colors.inkSoft, fontSize: 13, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.tealPale, borderColor: colors.tealDeep },
  chipText: { color: colors.ink, fontSize: 14 },
  chipTextOn: { color: colors.tealDeep, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primary: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: radii.pill,
    backgroundColor: colors.tealDeep,
    justifyContent: 'center',
  },
  primaryText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  secondary: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.tealDeep,
    justifyContent: 'center',
  },
  secondaryText: { color: colors.tealDeep, fontWeight: '600', fontSize: 14 },
  quiet: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  quietText: { color: colors.inkSoft, fontWeight: '600', fontSize: 14 },
  off: { opacity: 0.45 },
  line: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  warn: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  goalLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  goalChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.tealPale,
  },
  goalChipText: { color: colors.tealDeep, fontSize: 13, fontWeight: '600' },
  ask: {
    gap: 8,
    marginTop: 8,
    padding: 12,
    borderRadius: radii.panel,
    backgroundColor: colors.surfaceSoft,
  },
})
