import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useState } from 'react';
import type { Project } from '../../domain/project/project';
import { ShareProjectDialog } from './ShareProjectDialog';
import type { ReactNode } from 'react';
import { Text } from '../../theme/typography';
import { tokens as t } from '../../theme/tokens';
import { EditorButton } from './EditorControls';
import { MenuButton } from './MenuButton';
import type { MenuItem } from './Menu.types';
import { Icon, type IconName } from '../../theme/icons';
import { BrandMark } from '../../theme/BrandMark';

type Action = { icon: IconName; label: string; press: () => void; disabled?: boolean; active?: boolean };
type Props = { project: string; status: string; onHome: () => void; actions: Action[]; menus?: { label: string; items: MenuItem[] }[]; viewControls?: ReactNode; shareProject?: Project };

export function EditorHeader({ project, status, onHome, actions, menus, viewControls, shareProject }: Props) {
  const [showShare, setShowShare] = useState(false);
  const { width } = useWindowDimensions();
  const compact = width < 900;
  const stacked = width < 640;
  const exportAction = actions.find(action => action.icon === 'export');
  const renderAction = (action: Action) => (
    <EditorButton key={action.label} icon={action.icon} label={action.label}
      touch={compact} iconOnly primary={action.icon === 'export'}
      onPress={action.press} disabled={action.disabled} selected={action.active} />
  );

  return (
    <View style={[s.root, compact && s.compact, stacked && s.stacked]}>
      <View style={s.identity}>
        <EditorButton icon="chevL" label="Back to projects" iconOnly touch={compact} onPress={onHome} />
        {!stacked && <BrandMark size={26} />}
        <View style={s.name}>
          <Text numberOfLines={1} style={s.title}>{project}</Text>
          <span className="editor-save-status" role="status" aria-label={status} title={status}>
            <Icon name={status === 'Saved on device' ? 'checkCircle' : 'clock'} size={14} color="currentColor" />
          </span>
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
        {viewControls}
        {shareProject && <EditorButton icon="external" label="Share project" primary={false} touch={compact} iconOnly={compact} onPress={() => setShowShare(true)} />}
        {actions.filter(action => !compact || action !== exportAction).map(renderAction)}
      </View>
      {showShare && shareProject && <ShareProjectDialog project={shareProject} onClose={() => setShowShare(false)} />}
    </View>
  );
}

const s = StyleSheet.create({
  root: { paddingHorizontal: 16, paddingVertical: 9, backgroundColor: t.color.panel, borderBottomWidth: 1,
    borderColor: t.color.divider, alignItems: 'center', flexDirection: 'row', minHeight: t.layout.header, gap: 16 },
  compact: { paddingHorizontal: 8, paddingVertical: 4, gap: 6 },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 2 },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32, minWidth: 0 },
  name: { flex: 1, minWidth: 0, gap: 4, flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 13, fontWeight: '600', color: t.color.text, flexShrink: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  menuBar: { flexDirection: 'row', gap: 2 },
});
