/**
 * TextField — the single themed text input.
 *
 * States: normal / focus / disabled / error, plus secure and multiline. State
 * is carried by the border and the helper line, and the error line also gets a
 * glyph so it never relies on colour alone (plan §30).
 */
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { typeStyle } from './typography';

export interface TextFieldProps {
  label?: string;
  value: string;
  onChangeText?: (text: string) => void;
  placeholder?: string;
  multiline?: boolean;
  /** Visible lines reserved for a multiline field. */
  minLines?: number;
  secureTextEntry?: boolean;
  disabled?: boolean;
  /** Error message; also switches the field into its error state. */
  error?: string | null;
  /** Helper line below the field (hidden while an error is shown). */
  hint?: string;
  autoFocus?: boolean;
  /** Numeric / code columns use the skin's numeric font. */
  monospace?: boolean;
  keyboardType?: TextInputProps['keyboardType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoCorrect?: boolean;
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmitEditing?: () => void;
  /** RN 0.85 keyboard action; defaults to blur-and-submit (single line). */
  submitBehavior?: TextInputProps['submitBehavior'];
  maxLength?: number;
  /**
   * Which surface the field's label/hint sit on: `raised` (inside a Card, the
   * common case) or `base` (directly on the page). Light skins invert the text
   * ramp between the two.
   */
  tone?: 'base' | 'raised';
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  testID?: string;
  accessibilityLabel?: string;
}

export function TextField(props: TextFieldProps): React.JSX.Element {
  const { theme } = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const disabled = props.disabled ?? false;
  const hasError = Boolean(props.error);
  const multiline = props.multiline ?? false;

  const disabledPalette = theme.disabled ?? {
    bg: theme.bg.sunken,
    border: theme.border.colorStrong,
    text: theme.text.secondary,
  };
  const fieldBorder = theme.fieldBorder;
  const borderColor = hasError
    ? fieldBorder?.error ?? theme.semanticText.bad
    : disabled
      ? fieldBorder?.disabled ?? disabledPalette.border
      : focused
        ? fieldBorder?.focus ?? theme.accent.primary
        : fieldBorder?.normal ?? theme.border.colorStrong;

  const fontFamily = props.monospace ? theme.font.numeric : theme.font.ui;
  const lines = props.minLines ?? 3;
  const minHeight = multiline
    ? theme.type.body.lineHeight * lines + theme.space.md * 2
    : theme.touch.min;
  // The field box itself is `bg.overlay`, so everything inside it — typed text,
  // placeholder and the reveal glyph — uses the on-raised ramp regardless of the
  // host surface; only the label/hint depend on the host surface (tone).
  const hostSecondary = props.tone === 'base' ? theme.text.secondary : theme.onRaised.secondary;
  const hostMuted = props.tone === 'base' ? theme.text.muted : theme.onRaised.secondary;
  const fieldMuted = theme.onRaised.secondary;
  // Comic (light) skins cannot carry a red error line at 4.5:1, so the error
  // uses the readable ink plus a glyph instead of relying on hue (§30).
  const errorColor = props.tone === 'base' ? theme.text.primary : theme.semanticText.bad;

  return (
    <View style={[styles.root, { gap: theme.space.xs }, props.style]}>
      {props.label ? (
        <Text style={[typeStyle(theme, theme.type.note), { color: hostSecondary }]}>
          {props.label}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: disabled ? disabledPalette.bg : theme.bg.overlay,
            borderColor,
            borderWidth: focused || hasError ? 2 : Math.max(1.5, theme.border.hairline),
            borderRadius: theme.radius.md,
            paddingHorizontal: theme.space.md,
            paddingVertical: theme.space.sm,
            minHeight,
          },
        ]}>
        <TextInput
          value={props.value}
          onChangeText={props.onChangeText}
          placeholder={props.placeholder}
          placeholderTextColor={disabled ? disabledPalette.text : fieldMuted}
          multiline={multiline}
          secureTextEntry={props.secureTextEntry === true && !revealed}
          editable={!disabled}
          autoFocus={props.autoFocus}
          keyboardType={props.keyboardType}
          autoCapitalize={props.autoCapitalize}
          autoCorrect={props.autoCorrect}
          returnKeyType={props.returnKeyType}
          onSubmitEditing={props.onSubmitEditing}
          submitBehavior={props.submitBehavior ?? (multiline ? 'newline' : 'blurAndSubmit')}
          maxLength={props.maxLength}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          testID={props.testID}
          accessibilityLabel={props.accessibilityLabel ?? props.label}
          style={[
            typeStyle(theme, theme.type.body),
            {
              color: disabled ? disabledPalette.text : theme.onRaised.primary,
              fontFamily,
              flex: 1,
              minHeight: multiline ? minHeight - theme.space.md * 2 : undefined,
              padding: 0,
              textAlignVertical: multiline ? 'top' : 'center',
            },
            props.inputStyle,
          ]}
        />
        {props.secureTextEntry ? (
          <Pressable
            onPress={() => setRevealed(value => !value)}
            accessibilityRole="button"
            accessibilityLabel={revealed ? '隐藏输入内容' : '显示输入内容'}
            // The glyph is ~18dp tall inside the field row; space.sm(8) left an
            // effective ~34dp target (r7 D1 device audit), so the slop is sized
            // from the touch floor instead. 13dp still fits inside the row's
            // horizontal padding and does not reach the neighbouring input text.
            hitSlop={{
              top: Math.ceil((theme.touch.min - 18) / 2),
              bottom: Math.ceil((theme.touch.min - 18) / 2),
              left: Math.ceil((theme.touch.min - 18) / 2),
              right: Math.ceil((theme.touch.min - 18) / 2),
            }}
            style={styles.toggle}>
            {revealed
              ? <EyeOff size={18} color={fieldMuted} />
              : <Eye size={18} color={fieldMuted} />}
          </Pressable>
        ) : null}
      </View>
      {hasError ? (
        <Text style={[typeStyle(theme, theme.type.note), { color: errorColor }]}>
          {'⚠ '}{props.error}
        </Text>
      ) : props.hint ? (
        <Text style={[typeStyle(theme, theme.type.note), { color: hostSecondary }]}>
          {props.hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'stretch' },
  inputRow: { flexDirection: 'row', alignItems: 'center' },
  toggle: { paddingLeft: 0 },
});