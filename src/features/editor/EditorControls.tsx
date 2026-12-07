import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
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
    {icon && <Icon name={icon} size={18} color="currentColor" />}
    {!iconOnly && <span className="editor-button-label">{label}</span>}
  </button>;
}

export function SegmentedControl<T extends string>({ value, onChange, options, label, disabled, touch, variant = 'segmented' }: {
  value: T; onChange: (value: T) => void; options: { value: T; label: string; icon?: IconName; accessibilityLabel?: string; disabled?: boolean }[]; label: string; disabled?: boolean; touch?: boolean; variant?: 'segmented' | 'tabs';
}) {
  return <div role="tablist" aria-label={label} className={`editor-segmented${variant === 'tabs' ? ' is-tabs' : ''}${touch ? ' is-touch' : ''}`}
    onKeyDown={event => {
      if (event.code === 'Space') event.stopPropagation();
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      const current = tabs.indexOf(event.target as HTMLButtonElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
        : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next]?.focus();
    }} onKeyUp={event => { if (event.code === 'Space') event.stopPropagation(); }}>{options.map(option => {
    const unavailable = disabled || option.disabled;
    return <button key={option.value} type="button" role="tab" aria-label={option.accessibilityLabel ?? option.label}
      title={option.accessibilityLabel ?? option.label} disabled={unavailable} aria-selected={value === option.value}
      onClick={() => { if (option.value !== value) onChange(option.value); }}>
      {option.icon && <Icon name={option.icon} size={18} color="currentColor" />}
      {!!option.label && <span>{option.label}</span>}
    </button>;
  })}
  </div>;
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
    {icon && <Icon name={icon} size={16} color={t.color.textSecondary} />}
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
  panelHeader: { paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: t.color.dividerSoft, gap: 8 },
  panelTitle: { fontSize: 13, fontWeight: '600', color: t.color.text },
});
const s = StyleSheet.create({
  section: { paddingHorizontal: 16, paddingVertical: 16, minWidth: 0, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  sectionOnly: { paddingVertical: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 24, marginBottom: 12, gap: 8, minWidth: 0 },
  sectionHeadOnly: { marginBottom: 0 },
  sectionTitle: { fontSize: 12, fontWeight: '600', color: t.color.text },
  field: { flex: 1, minWidth: 0, minHeight: 36, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, borderRadius: t.layout.radiusField, borderWidth: 1, borderColor: 'transparent', backgroundColor: t.color.field, gap: 8 },
  focused: { borderColor: t.color.accent, backgroundColor: '#FFFFFF' },
  prefix: { fontSize: 11, color: t.color.textSecondary, flexShrink: 0, minWidth: 12 }, input: { flex: 1, width: 0, minWidth: 0, fontSize: 13, color: t.color.text, paddingVertical: 8, outlineStyle: 'none' as never },
  numericInput: { fontVariant: ['tabular-nums'] },
  readOnlyInput: { color: t.color.textSecondary },
});
