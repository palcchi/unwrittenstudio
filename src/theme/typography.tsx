import { useState } from 'react';
import { StyleSheet, Text as NativeText, TextInput as NativeTextInput, type TextInputProps, type TextProps, type TextStyle } from 'react-native';

function fontFor(weight?: TextStyle['fontWeight']) {
  const value = weight === 'bold' ? 700 : Number(weight ?? 400);
  if (value >= 800) return 'Inter_800ExtraBold';
  if (value >= 700) return 'Inter_700Bold';
  if (value >= 600) return 'Inter_600SemiBold';
  if (value >= 500) return 'Inter_500Medium';
  return 'Inter_400Regular';
}

export function Text({ style, ...props }: TextProps) {
  const fontFamily = fontFor(StyleSheet.flatten(style)?.fontWeight);
  return <NativeText {...props} style={[style, { fontFamily }]} />;
}

export function TextInput({ style, onChangeText, onBlur, value, ...props }: TextInputProps) {
  const fontFamily = fontFor(StyleSheet.flatten(style)?.fontWeight);
  const numeric = props.keyboardType === 'numeric';
  const [draft, setDraft] = useState<string | null>(null);
  return <NativeTextInput {...props} value={numeric ? draft ?? value : value}
    onChangeText={text => {
      if (numeric) {
        setDraft(text);
        if (!text.trim() || !Number.isFinite(Number(text))) return;
      }
      onChangeText?.(text);
    }}
    onBlur={event => { setDraft(null); onBlur?.(event); }}
    style={[style, { fontFamily, minWidth: 0 }]} />;
}
