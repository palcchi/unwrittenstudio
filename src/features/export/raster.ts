export type RasterFormat = 'png' | 'jpeg';

export async function downloadRaster(svg: string, filename: string, format: RasterFormat, scale: number) {
  const image = new Image();
  const source = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    image.src = source;
    await image.decode();
    const width = Math.round(image.naturalWidth * scale);
    const height = Math.round(image.naturalHeight * scale);
    if (!width || !height || width * height > 32_000_000) {
      throw new Error('Choose a smaller frame or export scale.');
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable.');
    if (format === 'jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(image, 0, 0, width, height);
    const mime = 'image/' + format;
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, mime, 0.92));
    if (!blob || blob.type !== mime) throw new Error('This browser could not encode the selected format.');
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement('a');
      link.download = filename + '.' + format;
      link.href = url;
      link.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return width + ' × ' + height;
  } finally {
    URL.revokeObjectURL(source);
  }
}
