import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../../theme/typography';
import { tokens as t } from '../../theme/tokens';
import { EditorButton, SegmentedControl } from './EditorControls';
import { MenuButton } from './MenuButton';
import type { MenuItem } from './Menu.types';
import type { IconName } from '../../theme/icons';

type Action = { icon: IconName; label: string; press: () => void; disabled?: boolean; active?: boolean };
type Props = { project: string; mode: 'Design' | 'Motion'; status: string; onHome: () => void; onSwitch: () => void; switchDisabled?: boolean; actions: Action[]; menus?: { label: string; items: MenuItem[] }[] };

export function EditorHeader({ project, mode, status, onHome, onSwitch, switchDisabled, actions, menus }: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 900;
  const stacked = width < 640;
  const exportAction = actions.find(action => action.icon === 'export');
  const renderAction = (action: Action) => (
    <EditorButton key={action.label} icon={action.icon} label={action.label}
      touch={compact} iconOnly={compact || action.icon !== 'export'} primary={action.icon === 'export'}
      onPress={action.press} disabled={action.disabled} selected={action.active} />
  );

  return (
    <View style={[s.root, compact && s.compact, stacked && s.stacked]}>
      <View style={s.identity}>
        <EditorButton icon="chevL" label="Back to projects" iconOnly touch={compact} onPress={onHome} />
        <View style={s.name}>
          <Text numberOfLines={1} style={s.title}>{project}</Text>
          <Text numberOfLines={1} style={s.status}>{status}</Text>
        </View>
        {compact && menus && (
          <MenuButton label="Editor menu" icon="dots" compact touch items={menus.flatMap(menu =>
            menu.items.map((item, index) => index === 0 ? { ...item, group: menu.label } : item)
          )} />
        )}
        {compact && exportAction && renderAction(exportAction)}
      </View>
      {!compact && menus && (
        <View style={s.menuBar}>
          {menus.map(menu => <MenuButton key={menu.label} label={menu.label} items={menu.items} />)}
        </View>
      )}
      <View style={s.actions}>
        <View style={[s.modes, compact && s.compactModes, stacked && s.stackedModes]}>
          <SegmentedControl label="Workspace" value={mode} onChange={onSwitch} touch={compact}
            options={[
              { value: 'Design', label: 'Design', accessibilityLabel: 'Back to Design', disabled: mode !== 'Design' && switchDisabled },
              { value: 'Motion', label: 'Motion', accessibilityLabel: 'Open in Motion', disabled: mode !== 'Motion' && switchDisabled },
            ]} />
        </View>
        {!compact && <View style={s.divider} />}
        {actions.filter(action => !compact || action !== exportAction).map(renderAction)}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { paddingHorizontal: 10, paddingVertical: 7, backgroundColor: t.color.panel, borderWidth: 1,
    borderColor: t.color.divider, alignItems: 'center', flexDirection: 'row', minHeight: 52,
    marginTop: 12, marginHorizontal: 12, borderRadius: t.layout.radiusCard, boxShadow: t.shadow.panel },
  compact: { marginHorizontal: 8, marginTop: 8, borderRadius: 10, padding: 4, gap: 6 },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 2 },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, minWidth: 0 },
  name: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontSize: 13, fontWeight: '600', color: t.color.text },
  status: { fontSize: 10, color: t.color.textMuted },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  menuBar: { flexDirection: 'row', marginRight: 16 },
  modes: { width: 148 },
  compactModes: { width: 128 },
  stackedModes: { flex: 1, width: 'auto', maxWidth: 184, marginRight: 'auto' },
  divider: { width: 1, height: 20, backgroundColor: t.color.dividerSoft, marginHorizontal: 5 },
});
