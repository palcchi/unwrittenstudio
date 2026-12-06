/** Frame-accurate timeline helpers. Persisted document values remain seconds for
 * schema-v2 compatibility; all editing/evaluation boundaries snap to frames.
 */
export function secondsToFrame(seconds: number, frameRate: number): number {
  const fps = Number.isFinite(frameRate) && frameRate > 0 ? Math.max(1, Math.round(frameRate)) : 30;
  return Math.max(0, Math.round((Number.isFinite(seconds) ? seconds : 0) * fps));
}

export function frameToSeconds(frame: number, frameRate: number): number {
  const fps = Number.isFinite(frameRate) && frameRate > 0 ? Math.max(1, Math.round(frameRate)) : 30;
  return Math.max(0, Math.round(Number.isFinite(frame) ? frame : 0)) / fps;
}

export function snapTimeToFrame(seconds: number, frameRate: number): number {
  return frameToSeconds(secondsToFrame(seconds, frameRate), frameRate);
}

export function formatTimecode(seconds: number, frameRate: number): string {
  const fps = Number.isFinite(frameRate) && frameRate > 0 ? Math.max(1, Math.round(frameRate)) : 30;
  const frame = secondsToFrame(seconds, fps);
  const wholeSeconds = Math.floor(frame / fps);
  const frameWithinSecond = frame - Math.floor(frame / fps) * fps;
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const secs = wholeSeconds % 60;
  const hourPrefix = hours > 0 ? `${String(hours).padStart(2, '0')}:` : '';
  return `${hourPrefix}${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frameWithinSecond).padStart(2, '0')}`;
}

export function durationToFrames(durationSeconds: number, frameRate: number): number {
  return secondsToFrame(durationSeconds, frameRate);
}
