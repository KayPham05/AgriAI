// Small sample images would read "0.0 MB"; show KB below 0.1 MB instead.
export function formatImageSize(bytes: number): string {
  if (bytes < 0.1 * 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
