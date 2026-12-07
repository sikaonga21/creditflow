/**
 * Redraws an image as a JPEG whose longest side is at most `maxSide`. The browser applies the
 * photo's rotation (EXIF) while decoding, and transparency becomes white. Null if it cannot be read.
 */
export async function toJpeg(image: Blob, maxSide: number, quality: number): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(image);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#fff'; // PNG transparency becomes white, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality));
  } catch {
    return null;
  }
}

/**
 * Shrinks a large phone photo before upload (longest side 2000 px, JPEG), so it sends quickly
 * on mobile data and stays readable. PDFs, small images and anything that fails are returned unchanged.
 */
export async function shrinkImage(file: File, maxSide = 2000, quality = 0.85): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.2 * 1024 * 1024) return file;
  const blob = await toJpeg(file, maxSide, quality);
  if (!blob || blob.size >= file.size) return file;
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified });
}
