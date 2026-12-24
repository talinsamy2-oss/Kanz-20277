export function extensionFromMimeType(mimeType: string): string {
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('png')) return 'png';
  if (lower.includes('webm')) return 'webm';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('quicktime') || lower.includes('mov')) return 'mov';
  if (lower.includes('mp4')) return 'mp4';
  return 'bin';
}

export function mimeTypeFromFilename(filename: string): string {
  const lower = (filename || '').toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.ogg')) return 'video/ogg';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  return 'application/octet-stream';
}

export function isValidGeneratedMediaFilename(filename: string): boolean {
  return /^(img|vid)-[a-z0-9-]+?\.(png|jpg|jpeg|webp|mp4|webm|ogg|mov)$/i.test(
    String(filename || '').trim()
  );
}
