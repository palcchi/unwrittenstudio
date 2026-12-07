import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { embedExportFonts } from './fonts';

type Options = { format: 'png' | 'jpeg' | 'gif'; frame: (seconds: number) => string; width: number; height: number;
  duration: number; frameRate: number; time: number; name: string; signal: AbortSignal; progress: (percent: number) => void };

export async function exportRaster(options: Options) {
  const { format, frame, signal } = options;
  const animated = format === 'gif';
  const scale = animated ? Math.min(1, 640 / Math.max(options.width, options.height)) : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(options.width * scale));
  canvas.height = Math.max(1, Math.round(options.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: animated });
  if (!ctx) throw new Error('Canvas rendering is unavailable.');
  const fps = Math.min(15, options.frameRate);
  const count = animated ? Math.ceil(options.duration * fps) : 1;
  const encoder = animated ? GIFEncoder() : null;
  for (let i = 0; i < count; i++) {
    if (signal.aborted) return;
    const svg = await embedExportFonts(frame(animated ? i / fps : options.time));
    if (signal.aborted) return;
    const image = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      image.src = url;
      await image.decode();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    } finally { URL.revokeObjectURL(url); }
    if (encoder) {
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const palette = quantize(data, 256);
      const end = Math.min((i + 1) / fps, options.duration);
      const delay = 10 * (Math.round(100 * end) - Math.round(100 * i / fps));
      encoder.writeFrame(applyPalette(data, palette), canvas.width, canvas.height, { palette, delay });
      options.progress(Math.round((i + 1) * 100 / count));
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
  encoder?.finish();
  const blob = encoder ? new Blob([encoder.bytes()], { type: 'image/gif' }) :
    await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Image encoding failed.')), 'image/' + format));
  if (signal.aborted) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = options.name + '.' + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
