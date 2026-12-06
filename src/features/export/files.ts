import { downloadTextFile } from './download';

export function pickProjectJson(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.oncancel = () => resolve(null);
    input.onchange = async () => {
      try { resolve(await input.files?.[0]?.text() ?? null); }
      catch (error) { reject(error); }
    };
    input.click();
  });
}

export async function deliverFile(name: string, text: string, mime: string): Promise<string> {
  if (downloadTextFile(name, text, mime) !== 'downloaded') throw new Error('The file could not be downloaded.');
  return 'Downloaded ' + name;
}
