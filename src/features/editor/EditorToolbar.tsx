import type { ReactNode } from 'react';
import { Icon, type IconName } from '../../theme/icons';

export function EditorToolbar({ label, children }: { label: string; children: ReactNode }) {
  return <div role="toolbar" aria-label={label} className="editor-toolbar" onPointerDown={event => event.stopPropagation()}
    onKeyDown={event => { if (event.code === 'Space') event.stopPropagation(); }}
    onKeyUp={event => { if (event.code === 'Space') event.stopPropagation(); }}>
    {children}
  </div>;
}

export function ToolbarButton({ label, icon, onClick, selected, disabled, title }: {
  label: string; icon: IconName; onClick: () => void; selected?: boolean; disabled?: boolean; title?: string;
}) {
  return <button type="button" className="editor-toolbar-button" aria-label={label} aria-pressed={selected}
    title={title ?? label} disabled={disabled} onClick={onClick}>
    <Icon name={icon} size={20} color="currentColor" />
  </button>;
}

export function ToolbarDivider() {
  return <span className="editor-toolbar-divider" aria-hidden="true" />;
}

export function WorkspaceModeSwitch({ mode, onSwitch, switchDisabled }: {
  mode: 'Design' | 'Motion'; onSwitch: () => void; switchDisabled?: boolean;
}) {
  return <div role="tablist" aria-label="Workspace" className="editor-workspace-modes"
    onKeyDown={event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      const current = tabs.indexOf(event.target as HTMLButtonElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
        : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next]?.focus();
    }}>
    {(['Design', 'Motion'] as const).map(value => <button key={value} type="button" role="tab"
      className="editor-toolbar-button editor-workspace-mode" aria-label={value === 'Design' ? 'Back to Design' : 'Open in Motion'}
      aria-selected={mode === value} disabled={mode !== value && switchDisabled}
      title={value === 'Motion' && mode !== value && switchDisabled ? 'Motion — select a frame first' : value}
      onClick={() => { if (mode !== value) onSwitch(); }}>
      <Icon name={value === 'Design' ? 'design' : 'motion'} size={20} color="currentColor" />
    </button>)}
  </div>;
}
