// Web download adapter for the export pipeline. Native has no file/share
// module in this bundle, so callers must handle 'unsupported' honestly
// (show the generated payload size and keep editing) instead of pretending
// a file was saved.
export type DownloadResult = 'downloaded' | 'unsupported';

export function downloadTextFile(filename: string, text: string, mime = 'image/svg+xml'): DownloadResult {
  try {
    const doc = (globalThis as any).document;
    const urlApi = (globalThis as any).URL;
    if (!doc?.createElement || !urlApi?.createObjectURL) return 'unsupported';
    const blob = new (globalThis as any).Blob([text], { type: `${mime};charset=utf-8` });
    downloadBlob(filename, blob);
    return 'downloaded';
  } catch {
    return 'unsupported';
  }
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export const safeFilename = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'unwritten-export';
