import sharp from 'sharp';
import { DomainError } from '../domain';
/** Decode and re-encode: never publish user metadata or trust a claimed MIME type. */
export async function sanitizePhoto(bytes: Buffer): Promise<Buffer> {
  if (bytes.length > 5 * 1024 * 1024) throw new DomainError('Use a photo under 5 MB');
  try {
    const image = sharp(bytes, { limitInputPixels: 24_000_000, animated: false }).timeout({
      seconds: 10,
    });
    const metadata = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(metadata.format || '') || (metadata.pages || 1) > 1)
      throw new Error('Invalid format');
    return await image
      .rotate()
      .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new DomainError('This image could not be read. Use a static JPG, PNG or WebP.');
  }
}
