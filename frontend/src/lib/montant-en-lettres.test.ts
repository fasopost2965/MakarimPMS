import { describe, expect, it } from 'vitest';
import { montantEnLettres } from './montant-en-lettres';

describe('montantEnLettres (MAD)', () => {
  it('convertit les montants simples et complexes en dirhams marocains', () => {
    expect(montantEnLettres(0)).toBe('Zéro dirham');
    expect(montantEnLettres(1)).toBe('Un dirham');
    expect(montantEnLettres(415)).toBe('Quatre cent quinze dirhams');
    expect(montantEnLettres('415.30')).toBe(
      'Quatre cent quinze dirhams et trente centimes',
    );
    expect(montantEnLettres(1572)).toBe(
      'Mille cinq cent soixante-douze dirhams',
    );
    expect(montantEnLettres(81.01)).toBe(
      'Quatre-vingt-un dirhams et un centime',
    );
  });
});
