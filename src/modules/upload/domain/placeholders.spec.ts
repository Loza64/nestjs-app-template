import { describe, expect, it } from '@jest/globals';
import { isBlurhashValid } from 'blurhash';
import sharp from 'sharp';
import { buildPlaceholderUrl, computeBlurhash } from './placeholders';

const image = (width: number, height: number) =>
  sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 30, g: 120, b: 200 },
    },
  })
    .png()
    .toBuffer();

describe('computeBlurhash', () => {
  it('genera un blurhash válido a partir de una imagen', async () => {
    const hash = await computeBlurhash(await image(640, 480));

    expect(hash).not.toBeNull();
    expect(isBlurhashValid(hash!).result).toBe(true);
  });

  it('funciona con imágenes más chicas que el tamaño de muestreo', async () => {
    const hash = await computeBlurhash(await image(4, 4));

    expect(isBlurhashValid(hash!).result).toBe(true);
  });

  it('devuelve null si el archivo no es una imagen procesable, sin lanzar errores', async () => {
    await expect(
      computeBlurhash(Buffer.from('no es una imagen')),
    ).resolves.toBeNull();
  });
});

describe('buildPlaceholderUrl', () => {
  const secureUrl =
    'https://res.cloudinary.com/demo/image/upload/v1712345678/carpeta/foto.jpg';

  it('agrega una transformación diminuta y desenfocada a la URL de Cloudinary', () => {
    expect(buildPlaceholderUrl(secureUrl, 'image')).toBe(
      'https://res.cloudinary.com/demo/image/upload/w_40,e_blur:1000,q_auto:low,f_auto/v1712345678/carpeta/foto.jpg',
    );
  });

  it('no aplica a videos, PDF ni URLs que no son de Cloudinary', () => {
    expect(buildPlaceholderUrl(secureUrl, 'raw')).toBeNull();
    expect(
      buildPlaceholderUrl('https://otro.cdn/foto.jpg', 'image'),
    ).toBeNull();
    expect(buildPlaceholderUrl(null, 'image')).toBeNull();
  });
});
