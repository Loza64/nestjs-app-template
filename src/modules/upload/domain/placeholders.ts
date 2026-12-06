import { encode } from 'blurhash';
import sharp from 'sharp';

const BLURHASH_SIZE = 32;
const BLURHASH_COMPONENTS = { x: 4, y: 3 };
const PLACEHOLDER_TRANSFORMATION = 'w_40,e_blur:1000,q_auto:low,f_auto';

export async function computeBlurhash(image: Buffer): Promise<string | null> {
  try {
    const { data, info } = await sharp(image)
      .rotate()
      .ensureAlpha()
      .resize(BLURHASH_SIZE, BLURHASH_SIZE, { fit: 'inside' })
      .raw()
      .toBuffer({ resolveWithObject: true });

    return encode(
      new Uint8ClampedArray(data),
      info.width,
      info.height,
      BLURHASH_COMPONENTS.x,
      BLURHASH_COMPONENTS.y,
    );
  } catch {
    return null;
  }
}

export function buildPlaceholderUrl(
  secureUrl: string | null | undefined,
  resourceType: string | null | undefined,
): string | null {
  if (!secureUrl || resourceType !== 'image') return null;

  const marker = '/image/upload/';
  const index = secureUrl.indexOf(marker);
  if (index === -1) return null;

  const cut = index + marker.length;
  return `${secureUrl.slice(0, cut)}${PLACEHOLDER_TRANSFORMATION}/${secureUrl.slice(cut)}`;
}
