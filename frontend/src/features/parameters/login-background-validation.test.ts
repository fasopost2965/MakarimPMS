import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOGIN_BACKGROUND_URL,
  validateLoginBackgroundDimensions,
  validateLoginBackgroundFile,
  validateLoginBackgroundUrlInput,
} from './login-background-validation';

describe('login-background-validation', () => {
  it('expose l’URL par défaut attendue', () => {
    expect(DEFAULT_LOGIN_BACKGROUND_URL).toContain(
      'encrypted-tbn0.gstatic.com/images',
    );
  });

  it('rejette un format MIME non autorisé (GIF)', async () => {
    const file = new File(['gif'], 'bg.gif', { type: 'image/gif' });
    const res = await validateLoginBackgroundFile(file);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('Format non supporté');
    }
  });

  it('rejette un fichier trop volumineux (> 4 Mo)', async () => {
    const big = new Uint8Array(4 * 1024 * 1024 + 1024);
    const file = new File([big], 'big.jpg', { type: 'image/jpeg' });
    const res = await validateLoginBackgroundFile(file);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('trop volumineuse');
    }
  });

  it('rejette des dimensions insuffisantes et l’orientation portrait', () => {
    expect(validateLoginBackgroundDimensions(640, 480)).toContain(
      'Dimensions insuffisantes',
    );
    expect(validateLoginBackgroundDimensions(900, 1400)).toContain(
      'Orientation portrait',
    );
    expect(validateLoginBackgroundDimensions(7000, 3000)).toContain(
      'Dimensions trop élevées',
    );
    expect(validateLoginBackgroundDimensions(1600, 900)).toBeNull();
  });

  it('valide un fichier PNG aux bonnes dimensions', async () => {
    const file = new File(['png-bytes'], 'hero.png', { type: 'image/png' });
    const res = await validateLoginBackgroundFile(file, async () => ({
      width: 1920,
      height: 1080,
    }));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.width).toBe(1920);
      expect(res.height).toBe(1080);
      expect(res.dataUrl).toContain('data:image/png;base64,');
    }
  });

  it('valide les URLs HTTPS et rejette javascript:', () => {
    expect(
      validateLoginBackgroundUrlInput('https://hotelmakarim.ma/hero.webp').ok,
    ).toBe(true);
    expect(validateLoginBackgroundUrlInput('javascript:alert(1)').ok).toBe(
      false,
    );
  });
});
