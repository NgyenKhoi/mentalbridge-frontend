import {
  Children,
  createContext,
  isValidElement,
  useContext,
  type Ref,
} from 'react'
import {
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native'

import { FAMILY_ALIASES, resolveFont, type FontRole } from '@/theme/fonts'

// Set inside a house Text so a nested Text with no font style keeps the parent's face.
const ParentRole = createContext<FontRole | undefined>(undefined)

function withFont(
  style: TextProps['style'],
  parent?: FontRole,
  heading = false,
) {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined
  const { fontFamily, fontWeight, fontStyle } = flat ?? {}
  if (parent && !fontFamily && !fontWeight && !fontStyle) {
    return { style, role: parent }
  }
  // Web renders h1-h4 in Lora (user-workspace-theme.css); a header Text without its own family follows.
  const alias = fontFamily
    ? FAMILY_ALIASES[fontFamily]
    : parent
      ? { role: parent }
      : heading
        ? { role: 'serif' as const, weight: 600 }
        : { role: 'sans' as const }
  // A concrete or system family stays untouched.
  if (!alias) return { style, role: parent ?? 'sans' }
  const resolved = resolveFont({
    role: alias.role,
    weight: fontWeight ?? alias.weight,
    italic: fontStyle === 'italic' || Boolean(alias.italic),
  })
  const rest = { ...flat }
  delete rest.fontWeight
  if (resolved.endsWith('_Italic')) delete rest.fontStyle
  return { style: [rest, { fontFamily: resolved }], role: alias.role }
}

export function Text({
  style,
  children,
  ref,
  ...props
}: TextProps & { ref?: Ref<RNText> | undefined }) {
  const parent = useContext(ParentRole)
  const font = withFont(
    style,
    parent,
    props.accessibilityRole === 'header' || props.role === 'heading',
  )
  return (
    <RNText {...props} ref={ref} style={font.style}>
      {/* Only nested elements need the role; plain strings stay as written. */}
      {Children.toArray(children).some(isValidElement) ? (
        <ParentRole.Provider value={font.role}>{children}</ParentRole.Provider>
      ) : (
        children
      )}
    </RNText>
  )
}

export function TextInput({
  style,
  ref,
  ...props
}: TextInputProps & { ref?: Ref<RNTextInput> | undefined }) {
  return <RNTextInput {...props} ref={ref} style={withFont(style).style} />
}

// Instance types, so `useRef<Text>` and `useRef<TextInput>` keep working.
/* eslint-disable @typescript-eslint/no-redeclare -- type and value share the name on purpose */
export type Text = RNText
export type TextInput = RNTextInput
/* eslint-enable @typescript-eslint/no-redeclare */
TextInput.State = RNTextInput.State
