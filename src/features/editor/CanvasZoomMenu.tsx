import { MenuButton } from './MenuButton';

type Props = {
  percent: number;
  zoomIn: () => void;
  zoomOut: () => void;
  fitPage: () => void;
  fitSelection: () => void;
  canFitSelection?: boolean;
  motion?: boolean;
};

/** View controls live above the inspector, separate from creation tools. */
export function CanvasZoomMenu({ percent, zoomIn, zoomOut, fitPage, fitSelection, canFitSelection = true, motion = false }: Props) {
  return <div className="editor-canvas-zoom">
    <MenuButton label={`Zoom (${percent}%)`} displayLabel={`${percent}%`} icon="chevD" items={[
      { label: motion ? 'Zoom preview in' : 'Zoom in', icon: 'plus', shortcut: '+', action: zoomIn, group: 'Canvas zoom' },
      { label: motion ? 'Zoom preview out' : 'Zoom out', icon: 'minus', shortcut: '−', action: zoomOut },
      { label: motion ? 'Fit all frames' : 'Fit page', icon: 'fitPage', shortcut: 'Shift+1', action: fitPage, separator: true },
      { label: motion ? 'Fit active frame' : 'Fit selection', icon: 'fitFrame', shortcut: 'Shift+2', action: fitSelection, disabled: !canFitSelection },
    ]} />
  </div>;
}
