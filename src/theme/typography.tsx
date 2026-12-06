import { useState } from 'react';
import { Text as NativeText, TextInput as NativeTextInput, type TextInputProps, type TextProps } from 'react-native';

export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[style, { fontFamily: 'Inter' }]} />;
}

export function TextInput({ style, onChangeText, onBlur, value, ...props }: TextInputProps) {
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
    style={[style, { fontFamily: 'Inter', minWidth: 0 }]} />;
}
