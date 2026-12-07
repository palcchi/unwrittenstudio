import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '../../theme/icons';
import { Text, TextInput } from '../../theme/typography';
import { tokens as t } from '../../theme/tokens';

export function EditorButton({ label, icon, onPress, disabled, selected, iconOnly, primary, touch, title }: {
  label: string; icon?: IconName; onPress: () => void; disabled?: boolean; selected?: boolean; iconOnly?: boolean; primary?: boolean; touch?: boolean; pill?: boolean; title?: string;
}) {
  return <button type="button" className={['editor-button', iconOnly && 'is-icon', primary && 'is-primary', touch && 'is-touch'].filter(Boolean).join(' ')}
    title={title ?? label} aria-label={label} aria-pressed={selected} disabled={disabled} onClick={onPress}
    onKeyDown={event => { if (event.code === 'Space') event.stopPropagation(); }}
    onKeyUp={event => { if (event.code === 'Space') event.stopPropagation(); }}>
    {icon && <Icon name={icon} size={16} color="currentColor" />}
    {!iconOnly && <span className="editor-button-label">{label}</span>}
  </button>;
}

export function SegmentedControl<T extends string>({ value, onChange, options, label, disabled, touch, variant = 'segmented' }: {
  value: T; onChange: (value: T) => void; options: { value: T; label: string; icon?: IconName; accessibilityLabel?: string; disabled?: boolean }[]; label: string; disabled?: boolean; touch?: boolean; variant?: 'segmented' | 'tabs';
}) {
  return <View accessibilityLabel={label} style={[s.segmented, variant === 'tabs' && s.tabContainer]}>{options.map(option => {
    const unavailable = disabled || option.disabled;
    return <Pressable key={option.value} accessibilityRole="tab" accessibilityLabel={option.accessibilityLabel ?? option.label}
      {...(Platform.OS === 'web' ? { title: option.accessibilityLabel ?? option.label } : {})}
      disabled={unavailable} aria-selected={value === option.value} aria-disabled={unavailable} accessibilityState={{ selected: value === option.value, disabled: unavailable }} onPress={() => { if (option.value !== value) onChange(option.value); }}
      style={({ pressed }) => [s.segment, variant === 'tabs' && s.tab, touch && s.touchSegment, value === option.value && (variant === 'tabs' ? s.tabSelected : s.segmentSelected), pressed && s.pressed, unavailable && s.disabled]}>
      {option.icon && <Icon name={option.icon} size={16} color={value === option.value ? t.color.accentText : t.color.textSecondary} />}
      {!!option.label && <Text numberOfLines={1} style={[s.segmentText, value === option.value && s.segmentTextOn]}>{option.label}</Text>}
    </Pressable>;
  })}
  </View>;
}

export function InspectorSection({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <View style={[s.section, children == null && s.sectionOnly]}><View style={[s.sectionHead, children == null && s.sectionHeadOnly]}><Text style={s.sectionTitle}>{title}</Text>{action}</View>{children}</View>;
}

export function PropertyField({ label, value, onChange, prefix, leading, icon, numeric, disabled, mixed = false, onFocus, onBlur }: {
  label: string; value: string | number; onChange: (text: string) => void; prefix?: string; numeric?: boolean;
  leading?: ReactNode; icon?: IconName; disabled?: boolean; mixed?: boolean; onFocus?: () => void; onBlur?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const formatted = mixed ? '' : String(typeof value === 'number' ? Math.round(value * 100) / 100 : value);
  const [draft, setDraft] = useState(formatted);
  return <View {...(Platform.OS === 'web' ? { title: label } : {})} style={[s.field, focused && !disabled && s.focused]}>
    {leading}
    {icon && <Icon name={icon} size={14} color={t.color.textSecondary} />}
    {prefix && <Text style={s.prefix}>{prefix}</Text>}
    <TextInput accessibilityLabel={label} editable={!disabled} keyboardType={numeric ? 'numeric' : 'default'} placeholder={mixed ? 'Mixed' : undefined}
      placeholderTextColor={t.color.textMuted}
      value={focused ? draft : formatted} onChangeText={text => {
        setDraft(text);
        // Allow intermediate signs/decimal points without persisting NaN geometry.
        if (!numeric || (text.trim() !== '' && Number.isFinite(Number(text)))) onChange(text);
      }} onFocus={() => { setDraft(formatted); setFocused(true); onFocus?.(); }}
      onBlur={() => { setFocused(false); onBlur?.(); }} selectTextOnFocus style={[s.input, numeric && s.numericInput, disabled && s.readOnlyInput]} />
  </View>;
}

export const editorStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, minWidth: 0 },
  subtle: { fontSize: 11, color: t.color.textMuted, lineHeight: 16 },
  panel: { backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 0, overflow: 'hidden' },
  floatingPanel: { borderRadius: 0 },
  panelHeader: { paddingHorizontal: 12, paddingVertical: 4, borderBottomWidth: 1, borderColor: t.color.divider, gap: 8 },
  panelTitle: { fontSize: 13, fontWeight: '600', color: t.color.text },
});
const s = StyleSheet.create({
  pressed: { opacity: 0.7 }, disabled: { opacity: 0.4 },
  tabContainer: { backgroundColor: 'transparent', borderWidth: 0, padding: 0, gap: 0 },
  tab: { flex: 1, minWidth: 0, minHeight: 36, paddingHorizontal: 10, borderRadius: 0, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabSelected: { borderBottomColor: t.color.accent, backgroundColor: 'transparent' },
  segmented: { flexDirection: 'row', minWidth: 0, backgroundColor: t.color.field, borderWidth: 1, borderColor: 'transparent', borderRadius: t.layout.radiusField, padding: 2, gap: 2 },
  segment: { minHeight: 28, minWidth: 0, flex: 1, paddingHorizontal: 6, borderRadius: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  touchSegment: { minHeight: 44, paddingHorizontal: 4 },
  segmentSelected: { backgroundColor: t.color.accentSoft },
  segmentText: { fontSize: 12, color: t.color.textMuted }, segmentTextOn: { color: t.color.text, fontWeight: '500' },
  section: { paddingHorizontal: 12, paddingVertical: 12, minWidth: 0, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  sectionOnly: { paddingVertical: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 24, marginBottom: 8, gap: 8, minWidth: 0 },
  sectionHeadOnly: { marginBottom: 0 },
  sectionTitle: { fontSize: 12, fontWeight: '600', color: t.color.text },
  field: { flex: 1, minWidth: 0, minHeight: 32, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderRadius: t.layout.radiusField, borderWidth: 1, borderColor: 'transparent', backgroundColor: t.color.field, gap: 8 },
  focused: { borderColor: t.color.accent, backgroundColor: '#FFFFFF' },
  prefix: { fontSize: 11, color: t.color.textSecondary, flexShrink: 0, minWidth: 12 }, input: { flex: 1, width: 0, minWidth: 0, fontSize: 12, color: t.color.text, paddingVertical: 6, outlineStyle: 'none' as never },
  numericInput: { fontVariant: ['tabular-nums'] },
  readOnlyInput: { color: t.color.textSecondary },
});
