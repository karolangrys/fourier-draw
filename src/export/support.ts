/** Kept separate from videoExporter so checking support doesn't pull the encoder/muxer into the main bundle. */
export function isVideoExportSupported(): boolean {
  return typeof VideoEncoder !== 'undefined' && typeof OffscreenCanvas !== 'undefined';
}
