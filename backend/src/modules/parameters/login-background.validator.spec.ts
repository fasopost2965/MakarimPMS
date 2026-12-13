import { BadRequestException } from '@nestjs/common';
import {
  extractImageDimensions,
  validateAndNormalizeLoginBackgroundUrl,
} from './login-background.validator';

function makePngDataUri(width: number, height: number): string {
  const buf = Buffer.alloc(24);
  // Signature PNG
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

describe('login-background.validator', () => {
  it('accepte null ou chaîne vide pour réinitialiser vers le défaut', () => {
    expect(validateAndNormalizeLoginBackgroundUrl(null)).toBeNull();
    expect(validateAndNormalizeLoginBackgroundUrl('   ')).toBeNull();
    expect(validateAndNormalizeLoginBackgroundUrl(undefined)).toBeUndefined();
  });

  it('accepte une URL HTTPS valide', () => {
    const url = 'https://example.com/hotel-makarim-hero.jpg';
    expect(validateAndNormalizeLoginBackgroundUrl(url)).toBe(url);
  });

  it('rejette un protocole non HTTP(S)', () => {
    expect(() =>
      validateAndNormalizeLoginBackgroundUrl('javascript:alert(1)'),
    ).toThrow(BadRequestException);
  });

  it('accepte un PNG valide aux dimensions suffisantes (1600×900)', () => {
    const uri = makePngDataUri(1600, 900);
    expect(validateAndNormalizeLoginBackgroundUrl(uri)).toBe(uri);
  });

  it('rejette un format data URI non supporté (GIF/SVG)', () => {
    expect(() =>
      validateAndNormalizeLoginBackgroundUrl(
        'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      ),
    ).toThrow(BadRequestException);
  });

  it('rejette une image trop petite (< 800×500)', () => {
    const uri = makePngDataUri(640, 480);
    expect(() => validateAndNormalizeLoginBackgroundUrl(uri)).toThrow(
      /Dimensions insuffisantes/,
    );
  });

  it('rejette une image en orientation portrait', () => {
    const uri = makePngDataUri(900, 1200);
    expect(() => validateAndNormalizeLoginBackgroundUrl(uri)).toThrow(
      /Orientation portrait/,
    );
  });

  it('rejette une image dépassant 6000×4000', () => {
    const uri = makePngDataUri(7000, 3000);
    expect(() => validateAndNormalizeLoginBackgroundUrl(uri)).toThrow(
      /Dimensions trop élevées/,
    );
  });

  it('extrait correctement les dimensions PNG', () => {
    const uri = makePngDataUri(1920, 1080);
    const buf = Buffer.from(uri.split(',')[1], 'base64');
    expect(extractImageDimensions(buf, 'png')).toEqual({
      width: 1920,
      height: 1080,
    });
  });
});
