import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../../theme/typography';
import { tokens as t } from '../../theme/tokens';
import { safeFilename } from './download';
import { deliverFile } from './files';
import { formatTimecode } from '../../domain/timeline/time';
import { EditorButton } from '../editor/EditorControls';
import { Icon } from '../../theme/icons';
import { embedExportFonts } from './fonts';
import { exportVideo, videoExportSize } from './video';

type Props = { name: string; width: number; height: number; frame: (time: number) => string;
  duration?: number; frameRate?: number; time?: number; close: () => void };
export function ExportDialog({ name, width, height, frame, duration = 0, frameRate = 30, time = 0, close }: Props) {
  const [percent, setPercent] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => task.current?.abort(), []);
  const cancel = () => { task.current?.abort(); close(); };
  async function save(format: 'svg' | 'png' | 'jpeg' | 'gif' | 'mp4' | 'webm') {
    if (task.current) return;
    const job = new AbortController();
    task.current = job;
    setPercent(0);
    setMessage('');
    try {
      const base = safeFilename(name);
      if (format === 'svg') {
        const svg = await embedExportFonts(frame(time));
        if (job.signal.aborted) return;
        const result = await deliverFile(base + '.svg', svg, 'image/svg+xml');
        if (!job.signal.aborted) setMessage(result);
      } else {
        const options = { width, height, frame, name: base, time, duration, frameRate, signal: job.signal, progress: setPercent };
        if (format === 'mp4' || format === 'webm') {
          await exportVideo(options, format);
        } else {
          const { exportRaster } = await import('./raster');
          await exportRaster({ ...options, format });
        }
        if (!job.signal.aborted) setMessage('Downloaded ' + base + '.' + format);
      }
    } catch (error) { if (!job.signal.aborted) setMessage(error instanceof Error ? error.message : 'Export failed.'); }
    finally { task.current = null; if (!job.signal.aborted) setPercent(null); }
  }
  const formats = Platform.OS === 'web' ? ['svg','png','jpeg'] as const : ['svg'] as const;
  const gifScale = Math.min(1, 640 / Math.max(width, height));
  const videoSize = videoExportSize(width, height);
  const hasVideoEncoder = typeof VideoEncoder !== 'undefined';
  return <Modal transparent animationType="fade" onRequestClose={cancel}><View style={s.backdrop}><View style={s.sheet}>
    <View style={s.header}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}><Text style={s.title}>Export</Text><Text numberOfLines={1} style={s.note}>{name}</Text></View>
      <EditorButton label={percent !== null ? 'Cancel export' : 'Close export'} icon="x" iconOnly onPress={cancel} />
    </View>
    <View style={s.sectionBody}>
      <View style={s.sectionHeading}><Text style={s.section}>Still image</Text><Text style={s.note}>{width} × {height}</Text></View>
      {duration > 0 && <Text style={s.note}>Playhead {formatTimecode(time, frameRate)}</Text>}
      <div className="export-formats">
        {formats.map(format => <button key={format} type="button" className="export-format" aria-label={format.toUpperCase()}
          title={`Download ${format.toUpperCase()}`} disabled={percent !== null} onClick={() => save(format)}
          onKeyDown={event => { if (event.code === 'Space') event.stopPropagation(); }}
          onKeyUp={event => { if (event.code === 'Space') event.stopPropagation(); }}>{format.toUpperCase()}</button>)}
      </div>
    </View>
    {duration > 0 && Platform.OS === 'web' && <View style={s.sectionBody}>
      <Text style={s.section}>Animation</Text>
      <div className="export-animation-row">
        <button type="button" className="export-format" aria-label="Export animated GIF" disabled={percent !== null} onClick={() => save('gif')}
          onKeyDown={event => { if (event.code === 'Space') event.stopPropagation(); }}
          onKeyUp={event => { if (event.code === 'Space') event.stopPropagation(); }}>GIF</button>
        <Text style={s.note}>{Math.round(width * gifScale)} × {Math.round(height * gifScale)}{`\n`}{duration}s · {Math.min(frameRate, 15)} FPS</Text>
      </div>
      {hasVideoEncoder && <div className="export-animation-row">
        {(['mp4', 'webm'] as const).map(format => (
          <button key={format} type="button" className="export-format"
            aria-label={`Export ${format === 'mp4' ? 'MP4' : 'WebM'} video`}
            disabled={percent !== null} onClick={() => save(format)}
            onKeyDown={event => { if (event.code === 'Space') event.stopPropagation(); }}
            onKeyUp={event => { if (event.code === 'Space') event.stopPropagation(); }}>
            {format === 'mp4' ? 'MP4' : 'WebM'}
          </button>
        ))}
        <Text style={s.note}>{videoSize.width} × {videoSize.height}{`\n`}{duration}s · {frameRate} FPS</Text>
      </div>}

    </View>}
    {percent !== null && <View style={s.sectionBody}>
      <Text accessibilityLiveRegion="polite" style={s.note}>Rendering {percent}%</Text>
      <View style={s.progressTrack}><View style={[s.progressBar, { width: `${percent}%` }]} /></View>
    </View>}
    {!!message && <Text accessibilityLiveRegion="polite" style={s.message}>{message}</Text>}
    <div className="export-backup-note" title="Open Projects and choose Backup to save an editable project JSON file.">
      <Icon name="info" size={14} /><span>Editable backup: Projects → Backup</span>
    </div>
  </View></View></Modal>;
}
const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(24,31,42,.24)', padding: 20 },
  sheet: { backgroundColor: '#fff', width: 360, maxWidth: '100%', borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: t.color.divider },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  title: { fontSize: 14, fontWeight: '600', color: t.color.text },
  section: { fontSize: 12, fontWeight: '600', color: t.color.text },
  sectionBody: { padding: 16, gap: 8, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  note: { fontSize: 11, lineHeight: 16, color: t.color.textSecondary },
  message: { fontSize: 12, lineHeight: 18, color: t.color.text, paddingHorizontal: 16, paddingTop: 12 },
  progressTrack: { height: 4, backgroundColor: t.color.field, borderRadius: 2, overflow: 'hidden' },
  progressBar: { height: 4, backgroundColor: t.color.accent },
});
