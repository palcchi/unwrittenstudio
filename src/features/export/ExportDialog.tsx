import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../theme/typography';
import { tokens as t } from '../../theme/tokens';
import { safeFilename } from './download';
import { deliverFile } from './files';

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
  const formats = Platform.OS === 'web' ? ['svg','png','jpeg', ...(duration > 0 ? ['gif'] as const : [])] as const : ['svg'] as const;
  return <Modal transparent animationType="fade" onRequestClose={cancel}><View style={s.backdrop}><View style={s.sheet}>
    <Text style={s.title}>Export {name}</Text><Text>{width} × {height} · Current frame</Text>
    {formats.map(format => <Pressable key={format} accessibilityRole="button" disabled={percent !== null} onPress={() => save(format)} style={s.button}>
      <Text>{format === 'gif' ? `Animated GIF · up to 640 px / ${Math.min(frameRate,15)} fps` : format.toUpperCase()}</Text></Pressable>)}
    {percent !== null && <Text accessibilityLiveRegion="polite">Rendering {percent}%</Text>}
    {!!message && <Text accessibilityLiveRegion="polite">{message}</Text>}
    <Pressable accessibilityRole="button" onPress={cancel} style={s.button}><Text>{percent !== null ? 'Cancel' : 'Close export'}</Text></Pressable>
  </View></View></Modal>;
}
const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(24,31,42,.45)', padding: 20 },
  sheet: { backgroundColor: '#fff', padding: 20, width: 320, maxWidth: '100%', gap: 10, borderRadius: 14 },
  title: { fontSize: 18, fontWeight: '600' },
  button: { minHeight: 40, borderRadius: 7, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: t.color.field },
});
