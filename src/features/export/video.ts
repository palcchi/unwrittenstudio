import { downloadBlob } from './download';

type VideoExportOptions = {
  name: string;
  width: number;
  height: number;
  duration: number;
  frameRate: number;
  frame: (seconds: number) => string;
  signal: AbortSignal;
  progress: (percent: number) => void;
};

export function videoExportSize(width: number, height: number) {
  const scale = Math.min(1, 1280 / Math.max(width, height));
  // H.264 encoders require even dimensions.
  const even = (value: number) => Math.max(2, Math.round(value * scale / 2) * 2);
  return { width: even(width), height: even(height) };
}

export async function exportVideo(options: VideoExportOptions, format: 'mp4' | 'webm') {
  const { signal, frame, duration, frameRate, progress } = options;
  const [{ BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, WebMOutputFormat, canEncodeVideo }, { drawExportFrame }] = await Promise.all([
    import('mediabunny'), import('./raster'),
  ]);
  if (signal.aborted) return;

  const size = videoExportSize(options.width, options.height);
  const codec = format === 'mp4' ? 'avc' : 'vp8';
  const quality = new Quality({ bitrate: 4_000_000 });
  if (!await canEncodeVideo(codec, { ...size, quality, frameRate })) {
    throw new Error(format === 'mp4'
      ? 'This browser cannot encode MP4 at this size. Try WebM or GIF.'
      : 'This browser cannot encode WebM at this size. Try GIF.');
  }
  if (signal.aborted) return;

  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas rendering is unavailable.');

  const target = new BufferTarget();
  const output = new Output({
    target,
    format: format === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
  });
  const source = new CanvasSource(canvas, { codec, quality, alpha: 'discard' });
  output.addVideoTrack(source);
  try {
    await output.start();
    const frameCount = Math.ceil(duration * frameRate);
    for (let index = 0; index < frameCount; index++) {
      const seconds = index / frameRate;
      await drawExportFrame(context, frame(seconds), signal);
      if (signal.aborted) return;
      // Video exports flatten empty areas onto white for predictable playback.
      context.globalCompositeOperation = 'destination-over';
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.globalCompositeOperation = 'source-over';
      await source.add(seconds, Math.min(1 / frameRate, duration - seconds));
      if (signal.aborted) return;
      progress(Math.round((index + 1) * 100 / frameCount));
    }
    await output.finalize();
    if (signal.aborted) return;
    if (!target.buffer?.byteLength) throw new Error('Video encoding produced an empty file.');
    downloadBlob(options.name + '.' + format, new Blob([target.buffer], { type: 'video/' + format }));
  } finally {
    if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel();
  }
}
