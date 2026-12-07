import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../theme/typography';
import { tokens as t } from '../../theme/tokens';
import { safeFilename } from './download';
import { deliverFile } from './files';
import { formatTimecode } from '../../domain/timeline/time';

type Props = { name: string; width: number; height: number; frame: (time: number) => string;
  duration?: number; frameRate?: number; time?: number; close: () => void };
export function ExportDialog({ name, width, height, frame, duration = 0, frameRate = 30, time = 0, close }: Props) {
  const [percent, setPercent] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => task.current?.abort(), []);
  const cancel = () => { task.current?.abort(); close(); };
  async function save(format: 'svg' | 'png' | 'jpeg' | 'gif') {
    if (task.current) return;
    const job = new AbortController();
    task.current = job;
    setPercent(0);
    setMessage('');
    try {
      const base = safeFilename(name);
      if (format === 'svg') {
        const result = await deliverFile(base + '.svg', frame(time), 'image/svg+xml');
        if (!job.signal.aborted) setMessage(result);
      } else {
        const { exportRaster } = await import('./raster');
        await exportRaster({ format, width, height, frame, name: base, time, duration, frameRate, signal: job.signal, progress: setPercent });
        if (!job.signal.aborted) setMessage('Downloaded ' + base + '.' + format);
      }
    } catch (error) { if (!job.signal.aborted) setMessage(error instanceof Error ? error.message : 'Export failed.'); }
    finally { task.current = null; if (!job.signal.aborted) setPercent(null); }
  }
  const formats = Platform.OS === 'web' ? ['svg','png','jpeg'] as const : ['svg'] as const;
  const gifScale = Math.min(1, 640 / Math.max(width, height));
  return <Modal transparent animationType="fade" onRequestClose={cancel}><View style={s.backdrop}><View style={s.sheet}>
    <Text style={s.title}>Export {name}</Text>
    <Text style={s.section}>Still image</Text>
    <Text style={s.note}>{width} × {height}{duration > 0 ? ` · Playhead ${formatTimecode(time, frameRate)}` : ' · Selected frame'}</Text>
    {formats.map(format => <Pressable key={format} accessibilityRole="button" disabled={percent !== null} onPress={() => save(format)} style={s.button}>
      <Text>{format.toUpperCase()}</Text></Pressable>)}
    {duration > 0 && Platform.OS === 'web' && <>
      <Text style={s.section}>Animation</Text>
      <Text style={s.note}>{Math.round(width * gifScale)} × {Math.round(height * gifScale)} · {duration}s · {Math.min(frameRate, 15)} FPS</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Export animated GIF" disabled={percent !== null} onPress={() => save('gif')} style={s.button}><Text>Animated GIF</Text></Pressable>
    </>}
    <Text style={s.note}>For editable projects, use Backup in Projects to save a JSON file.</Text>
    {percent !== null && <Text accessibilityLiveRegion="polite">Rendering {percent}%</Text>}
    {!!message && <Text accessibilityLiveRegion="polite">{message}</Text>}
    <Pressable accessibilityRole="button" onPress={cancel} style={s.button}><Text>{percent !== null ? 'Cancel' : 'Close export'}</Text></Pressable>
  </View></View></Modal>;
}
const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(24,31,42,.45)', padding: 20 },
  sheet: { backgroundColor: '#fff', padding: 20, width: 340, maxWidth: '100%', gap: 8, borderRadius: 3 },
  title: { fontSize: 18, fontWeight: '600' },
  section: { fontSize: 12, fontWeight: '600', marginTop: 8 },
  note: { fontSize: 11, lineHeight: 16, color: t.color.textSecondary },
  button: { minHeight: 36, borderRadius: 2, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: t.color.field },
});
