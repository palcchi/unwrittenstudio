import { isSafeImageSource, isSafeSvg, rasterNeedsSnapshot, MAX_IMAGE_BYTES, MAX_IMAGE_DIMENSION, type LayerImage } from '../../domain/design/images';

export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg';

function readDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('This image could not be read.'));
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('This image could not be read.'));
    reader.readAsDataURL(file);
  });
}

function checkDimensions(width: number, height: number) {
  if (!width || !height || width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION || width * height > 100_000_000) throw new Error('Use an image up to 32,768 px per side and 100 megapixels.');
}

async function snapshotRaster(blob: Blob): Promise<Blob> {
  // HTML's createImageBitmap algorithm specifies the default image, or first
  // animation frame. Unlike an <img>, the bitmap never advances with wall time.
  // https://html.spec.whatwg.org/multipage/imagebitmap-and-animations.html
  const bitmap = await createImageBitmap(blob).catch(() => { throw new Error('This animated image could not be decoded. Export a still PNG and try again.'); });
  try {
    checkDimensions(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image decoding is unavailable in this browser.');
    context.drawImage(bitmap, 0, 0);
    const still = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('This image could not be saved as a still.')), 'image/png'));
    if (still.size > MAX_IMAGE_BYTES) throw new Error('The still image is larger than 2 MB. Resize the image or export a smaller PNG first.');
    return still;
  } finally { bitmap.close(); }
}

/** SVG remains an embedded image; its markup never enters the application DOM. */
export async function loadImageAsset(file: File): Promise<{ name: string; image: LayerImage }> {
  if (!file.size || file.size > MAX_IMAGE_BYTES) throw new Error('Choose an image smaller than 2 MB.');
  const extension = file.name.split('.').at(-1)?.toLowerCase();
  const mimeByExtension: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' };
  const type = file.type || mimeByExtension[extension ?? ''];
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'].includes(type)) throw new Error('Choose a PNG, JPG, WebP, GIF, or SVG image.');
  let blob: Blob = new Blob([file], { type });
  if (type === 'image/svg+xml') {
    const raw = await file.text();
    if (/<!DOCTYPE|<!ENTITY/i.test(raw)) throw new Error('This SVG contains an external document definition. Export a plain SVG and try again.');
    // Permit a normal XML declaration/comments in a file, but save one canonical
    // static SVG root. JSON validation accepts only that canonical form.
    const parsed = new DOMParser().parseFromString(raw, 'image/svg+xml');
    const root = parsed.documentElement;
    if (parsed.querySelector('parsererror') || root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg') throw new Error('This SVG could not be read.');
    const walker = parsed.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
    const comments: Node[] = []; while (walker.nextNode()) comments.push(walker.currentNode);
    comments.forEach(node => node.parentNode?.removeChild(node));
    const serialized = new XMLSerializer().serializeToString(root);
    if (!isSafeSvg(serialized)) throw new Error('Use a static SVG with paths, shapes, and text. Scripts, external assets, and embedded HTML are not supported.');
    blob = new Blob([serialized], { type });
  }
  let src = await readDataUrl(blob);
  if (!isSafeImageSource(src)) throw new Error('The image contents do not match a supported file format.');
  if (type !== 'image/svg+xml' && rasterNeedsSnapshot(new Uint8Array(await blob.arrayBuffer()), type)) {
    blob = await snapshotRaster(blob);
    src = await readDataUrl(blob);
  }
  const dimensions = await new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error('This image could not be decoded. Try exporting it again.'));
    image.src = src;
  });
  checkDimensions(dimensions.width, dimensions.height);
  return { name: file.name.replace(/\.[^.]+$/, '') || 'Image', image: { src, fit: 'cover', positionX: 50, positionY: 50, naturalWidth: dimensions.width, naturalHeight: dimensions.height } };
}
