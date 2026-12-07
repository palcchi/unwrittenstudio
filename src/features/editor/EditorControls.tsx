import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '../../theme/icons';
import { Text, TextInput } from '../../theme/typography';
import { tokens as t } from '../../theme/tokens';

export function EditorButton({ label, icon, onPress, disabled, selected, iconOnly, primary, touch }: {
  label: string; icon?: IconName; onPress: () => void; disabled?: boolean; selected?: boolean; iconOnly?: boolean; primary?: boolean; touch?: boolean; pill?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  return <Pressable {...(Platform.OS === 'web' && iconOnly ? { title: label } : {})} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }}
    aria-disabled={disabled} aria-pressed={selected} disabled={disabled} onPress={onPress} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
    style={({ pressed }) => [s.button, iconOnly && s.iconButton, touch && s.touch, touch && iconOnly && s.touchIcon, primary && s.primary, selected && !primary && s.buttonSelected,
      hovered && !primary && !selected && s.hovered, pressed && s.pressed, disabled && s.disabled]}>
    {icon && <Icon name={icon} size={17} color={primary ? '#FFFFFF' : selected ? t.color.accentText : t.color.textSecondary} />}
    {!iconOnly && <Text style={[s.buttonText, primary && s.primaryText]}>{label}</Text>}
  </Pressable>;
}

export function SegmentedControl<T extends string>({ value, onChange, options, label, disabled, touch, variant = 'segmented' }: {
  value: T; onChange: (value: T) => void; options: { value: T; label: string; icon?: IconName; accessibilityLabel?: string; disabled?: boolean }[]; label: string; disabled?: boolean; touch?: boolean; variant?: 'segmented' | 'tabs';
}) {
  return <View accessibilityLabel={label} style={[s.segmented, variant === 'tabs' && s.tabContainer]}>{options.map(option => {
    const unavailable = disabled || option.disabled;
    return <Pressable key={option.value} accessibilityRole="tab" accessibilityLabel={option.accessibilityLabel ?? option.label}
      disabled={unavailable} aria-selected={value === option.value} aria-disabled={unavailable} accessibilityState={{ selected: value === option.value, disabled: unavailable }} onPress={() => { if (option.value !== value) onChange(option.value); }}
      style={({ pressed }) => [s.segment, variant === 'tabs' && s.tab, touch && s.touchSegment, value === option.value && (variant === 'tabs' ? s.tabSelected : s.segmentSelected), pressed && s.pressed, unavailable && s.disabled]}>
      {option.icon && <Icon name={option.icon} size={15} />}
      {!!option.label && <Text numberOfLines={1} style={[s.segmentText, value === option.value && s.segmentTextOn]}>{option.label}</Text>}
    </Pressable>;
  })}
  </View>;
}

export function InspectorSection({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <View style={s.section}><View style={s.sectionHead}><Text style={s.sectionTitle}>{title}</Text>{action}</View>{children}</View>;
}

export function PropertyField({ label, value, onChange, prefix, leading, numeric, disabled, mixed = false, onFocus, onBlur }: {
  label: string; value: string | number; onChange: (text: string) => void; prefix?: string; numeric?: boolean;
  leading?: ReactNode; disabled?: boolean; mixed?: boolean; onFocus?: () => void; onBlur?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const formatted = mixed ? '' : String(typeof value === 'number' ? Math.round(value * 100) / 100 : value);
  const [draft, setDraft] = useState(formatted);
  return <View style={[s.field, focused && s.focused, disabled && s.disabled]}>
    {leading}
    {prefix && <Text style={s.prefix}>{prefix}</Text>}
    <TextInput accessibilityLabel={label} editable={!disabled} keyboardType={numeric ? 'numeric' : 'default'} placeholder={mixed ? 'Mixed' : undefined}
      placeholderTextColor={t.color.textMuted}
      value={focused ? draft : formatted} onChangeText={text => {
        setDraft(text);
        // Allow intermediate signs/decimal points without persisting NaN geometry.
        if (!numeric || (text.trim() !== '' && Number.isFinite(Number(text)))) onChange(text);
      }} onFocus={() => { setDraft(formatted); setFocused(true); onFocus?.(); }}
      onBlur={() => { setFocused(false); onBlur?.(); }} selectTextOnFocus style={s.input} />
  </View>;
}

export const editorStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fieldRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  subtle: { fontSize: 11, color: t.color.textMuted, lineHeight: 16 },
  panel: { backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 0, overflow: 'hidden' },
  floatingPanel: { borderRadius: 0 },
  panelHeader: { paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: 1, borderColor: t.color.dividerSoft, gap: 8 },
  panelTitle: { fontSize: 13, fontWeight: '600', color: t.color.text },
});
const s = StyleSheet.create({
  button: { minHeight: 32, borderRadius: 3, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  iconButton: { width: 32, paddingHorizontal: 0 }, buttonText: { fontSize: 12, fontWeight: '500', color: t.color.text },
  touch: { minHeight: 44 }, touchIcon: { width: 44 },
  buttonSelected: { backgroundColor: t.color.accentSoft },
  primary: { backgroundColor: t.color.primary }, primaryText: { color: '#FFFFFF' },
  hovered: { backgroundColor: t.color.hover }, pressed: { opacity: 0.7 }, disabled: { opacity: 0.35 },
  tabContainer: { backgroundColor: 'transparent', borderWidth: 0, padding: 0, gap: 0 },
  tab: { flex: 1, minWidth: 56, minHeight: 34, paddingHorizontal: 10, borderRadius: 0, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabSelected: { borderBottomColor: t.color.accent, backgroundColor: 'transparent' },
  segmented: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: t.color.divider, borderRadius: 3, padding: 1, gap: 1 },
  segment: { minHeight: 28, flex: 1, paddingHorizontal: 8, borderRadius: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  touchSegment: { minHeight: 44, paddingHorizontal: 4 },
  segmentSelected: { backgroundColor: t.color.accentSoft },
  segmentText: { fontSize: 12, color: t.color.textMuted }, segmentTextOn: { color: t.color.text, fontWeight: '500' },
  section: { padding: 12, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { fontSize: 12, fontWeight: '600', color: t.color.text },
  field: { flex: 1, minHeight: 30, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderRadius: t.layout.radiusField, borderWidth: 1, borderColor: 'transparent', backgroundColor: t.color.field, gap: 6 },
  focused: { borderColor: t.color.accent, backgroundColor: '#FFFFFF' },
  prefix: { fontSize: 11, color: t.color.textMuted, flexShrink: 0 }, input: { flex: 1, width: 0, fontSize: 12, color: t.color.text, paddingVertical: 6, outlineStyle: 'none' as never },
});
